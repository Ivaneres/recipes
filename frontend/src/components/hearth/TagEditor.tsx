import { useState } from 'react';
import { Icon } from './Icon';

interface TagEditorProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  emptyText?: string;
}

export function TagEditor({
  tags,
  onChange,
  placeholder = 'Add a tag, e.g. Vegetarian',
  emptyText = 'No tags yet.',
}: TagEditorProps) {
  const [input, setInput] = useState('');

  const addTag = () => {
    const next = input.trim().replace(/^#+/, '').replace(/\s+/g, ' ');
    if (!next) return;
    if (!tags.some((tag) => tag.toLowerCase() === next.toLowerCase())) {
      onChange([...tags, next]);
    }
    setInput('');
  };

  const removeTag = (index: number) => onChange(tags.filter((_, i) => i !== index));

  return (
    <>
      <div className="h-tag-editor">
        <input
          className="h-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addTag();
            }
          }}
          placeholder={placeholder}
          aria-label="Add tag"
        />
        <button type="button" className="h-btn h-btn-ghost" onClick={addTag} disabled={!input.trim()}>
          <Icon name="plus" />
          Add
        </button>
      </div>
      <div className="h-tag-editor-row">
        {tags.map((tag, index) => (
          <button
            key={`${tag}-${index}`}
            type="button"
            className="h-tag-btn"
            onClick={() => removeTag(index)}
            aria-label={`Remove tag ${tag}`}
          >
            {tag} <span aria-hidden="true">×</span>
          </button>
        ))}
        {tags.length === 0 && <span className="h-muted" style={{ fontSize: 13 }}>{emptyText}</span>}
      </div>
    </>
  );
}
