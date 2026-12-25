import { Link } from 'react-router-dom';
import { Icon } from '../components/hearth/Icon';

export default function AddRecipe() {
  return (
    <div className="h-wrap h-page">
      <Link to="/recipes" className="h-back" style={{ marginBottom: 8 }}>
        <Icon name="chevL" />
        Back to recipes
      </Link>
      <div className="h-page-head" style={{ marginTop: 10 }}>
        <div>
          <span className="h-eyebrow">One clear entry point</span>
          <h1>Add a recipe.</h1>
          <p>Write it from scratch, pull it in from a link, or turn one or many photos into recipes — all start here.</p>
        </div>
      </div>

      <div className="h-choice-grid">
        <Link to="/add/manual" className="h-choice">
          <span className="ic">
            <Icon name="book" />
          </span>
          <h2>Write it out</h2>
          <p>Add ingredients, steps, timings, a cover image and tags in one guided form.</p>
          <span className="h-btn h-btn-primary">
            <Icon name="plus" />
            Create manually
          </span>
        </Link>

        <Link to="/add/import" className="h-choice">
          <span className="ic" style={{ background: 'var(--forest-soft)', color: 'var(--forest)' }}>
            <Icon name="spark" />
          </span>
          <h2>Import from a link</h2>
          <p>Paste a URL from a food blog or social post, then review and tidy up the result.</p>
          <span className="h-btn h-btn-ghost">
            <Icon name="link" />
            Import from URL
          </span>
        </Link>

        <Link to="/add/import/photo" className="h-choice">
          <span className="ic" style={{ background: 'var(--forest-soft)', color: 'var(--forest)' }}>
            <Icon name="image" />
          </span>
          <h2>Import from photos</h2>
          <p>Upload or take photos or scans of a recipe card, cookbook page or screenshot and let OCR read the text.</p>
          <span className="h-btn h-btn-ghost">
            <Icon name="upload" />
            Upload photos
          </span>
        </Link>

        <Link to="/add/import/bulk-photos" className="h-choice">
          <span className="ic" style={{ background: 'var(--forest-soft)', color: 'var(--forest)' }}>
            <Icon name="camera" />
          </span>
          <h2>Import many recipes</h2>
          <p>Upload or take a batch of photos from different recipes and split them into separate recipe drafts.</p>
          <span className="h-btn h-btn-ghost">
            <Icon name="camera" />
            Start bulk import
          </span>
        </Link>
      </div>
    </div>
  );
}
