import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { useEffect, useState } from 'react';
import api from '../services/api';
import { apiOrigin } from '../utils/imageUrl';

interface RichTextEditorProps {
  content: string;
  onChange: (content: string) => void;
  placeholder?: string;
}

export default function RichTextEditor({ content, onChange, placeholder }: RichTextEditorProps) {
  const [uploading, setUploading] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Image.configure({ inline: true, allowBase64: true }),
      Placeholder.configure({
        placeholder: placeholder || 'Start typing…',
        emptyEditorClass: 'is-editor-empty',
      }),
    ],
    content,
    onUpdate: ({ editor: current }) => onChange(current.getHTML()),
  });

  useEffect(() => {
    if (editor && content !== undefined && editor.getHTML() !== content) {
      editor.commands.setContent(content || '');
    }
  }, [content, editor]);

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/') || !editor) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await api.post('/recipes/upload-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const imageUrl: string = response.data.image_url;
      let fullUrl = imageUrl;
      if (!imageUrl.startsWith('http')) {
        const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';
        fullUrl = `${apiOrigin(apiBaseUrl)}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
      }
      editor.chain().focus().setImage({ src: fullUrl }).run();
    } catch (error) {
      console.error('Error uploading image:', error);
      alert('Failed to upload image');
    } finally {
      setUploading(false);
    }
  };

  if (!editor) return null;

  return (
    <div className="h-rte">
      <div className="h-rte-toolbar" onClick={() => editor.commands.focus()}>
        <button
          type="button"
          className={`h-rte-btn ${editor.isActive('bold') ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            editor.chain().focus().toggleBold().run();
          }}
          disabled={!editor.can().chain().focus().toggleBold().run()}
          aria-label="Bold"
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          className={`h-rte-btn ${editor.isActive('italic') ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            editor.chain().focus().toggleItalic().run();
          }}
          disabled={!editor.can().chain().focus().toggleItalic().run()}
          aria-label="Italic"
        >
          <em>I</em>
        </button>
        <button
          type="button"
          className={`h-rte-btn ${editor.isActive('bulletList') ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            editor.chain().focus().toggleBulletList().run();
          }}
          aria-label="Bullet list"
        >
          •
        </button>
        <label className="h-rte-btn" onClick={(e) => e.stopPropagation()}>
          {uploading ? 'Uploading…' : 'Image'}
          <input type="file" accept="image/*" onChange={(e) => void handleFileInput(e)} style={{ display: 'none' }} disabled={uploading} />
        </label>
      </div>
      <div className="h-rte-content" onClick={() => editor.commands.focus()}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
