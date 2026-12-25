import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CameraCaptureDialog } from './CameraCaptureDialog'
import { CAMERA_GUIDE, mapGuideToSource } from '../../utils/cameraCrop'

function makeStream() {
  const stop = vi.fn()
  return { stream: { getTracks: () => [{ stop }] } as unknown as MediaStream, stop }
}

function renderDialog(onCapture = vi.fn(), onClose = vi.fn()) {
  return render(<CameraCaptureDialog open onClose={onClose} onCapture={onCapture} />)
}

describe('mapGuideToSource', () => {
  it('maps the guide through object-fit cover scaling', () => {
    // 16:9 source in a 3:4 stage: video is height-scaled and cropped left/right.
    const crop = mapGuideToSource(300, 400, 1600, 900)
    expect(crop.sx).toBeGreaterThan(300)
    expect(crop.sy).toBe(36)
    expect(crop.sh).toBe(828)
    expect(crop.sw).toBeLessThan(800)
    expect(crop.sx + crop.sw).toBeLessThanOrEqual(1600)
    expect(CAMERA_GUIDE.left).toBeLessThan(CAMERA_GUIDE.right)
  })

  it('returns safe bounds for invalid dimensions', () => {
    expect(mapGuideToSource(0, 0, 0, 0)).toEqual({ sx: 0, sy: 0, sw: 1, sh: 1 })
  })
})

describe('CameraCaptureDialog', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    URL.createObjectURL = vi.fn(() => 'blob:camera')
    URL.revokeObjectURL = vi.fn()
  })

  it('shows camera start error when mediaDevices is unavailable', async () => {
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: undefined })
    renderDialog()
    expect(await screen.findByRole('alert')).toHaveTextContent('Camera capture is not available')
    expect(screen.getByRole('button', { name: 'Capture photo' })).toBeDisabled()
    vi.unstubAllGlobals()
  })

  it('shows permission error cleanly', async () => {
    const getUserMedia = vi.fn().mockRejectedValue({ name: 'NotAllowedError' })
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia } })
    renderDialog()
    expect(await screen.findByRole('alert')).toHaveTextContent('Camera access was blocked')
    expect(screen.getByRole('button', { name: 'Capture photo' })).toBeDisabled()
    vi.unstubAllGlobals()
  })

  it('shows a live crop guide and captures the cropped video frame', async () => {
    const { stream, stop } = makeStream()
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia } })
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
      callback(new Blob(['cropped'], { type: 'image/jpeg' }))
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 300,
      height: 400,
      right: 300,
      bottom: 400,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect)

    const onCapture = vi.fn()
    const { unmount } = render(
      <CameraCaptureDialog open onClose={vi.fn()} onCapture={onCapture} />
    )
    const video = document.querySelector('video') as HTMLVideoElement
    Object.defineProperty(video, 'srcObject', { writable: true, value: null })
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 1600 })
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 900 })
    video.play = vi.fn().mockResolvedValue(undefined)
    fireEvent.loadedMetadata(video)

    expect(screen.getByText('Take a photo')).toBeInTheDocument()
    expect(screen.getByText(/photo is cropped to the guide/i)).toBeInTheDocument()
    expect(document.querySelector('.h-camera-guide')).toBeInTheDocument()

    const shutter = screen.getByRole('button', { name: 'Capture photo' })
    await waitFor(() => expect(shutter).toBeEnabled())
    await userEvent.click(shutter)

    await waitFor(() => expect(onCapture).toHaveBeenCalledTimes(1))
    const file = onCapture.mock.calls[0][0] as File
    expect(file.name).toMatch(/^recipe-photo-\d+\.jpg$/)
    expect(file.type).toBe('image/jpeg')
    expect(drawImage).toHaveBeenCalledWith(
      video,
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
      0,
      0,
      expect.any(Number),
      expect.any(Number)
    )

    unmount()
    expect(stop).toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})
