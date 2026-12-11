'use client';
import { forwardRef, Component } from 'react';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { useTheme } from '../../hooks/useTheme';

class EditorErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return <div className="text-danger p-2 border border-danger">Editor Error: {this.state.error?.message}</div>;
    }
    return this.props.children;
  }
}

export const RichTextEditor = forwardRef(function RichTextEditor(
  { label, error, className = '', value, onChange, placeholder },
  ref
) {
  const { isDark } = useTheme();

  return (
    <div className={`space-y-1.5 ${isDark ? 'quill-dark' : 'quill-light'}`}>
      <style>{`
        .quill-dark .ql-editor { color: #f3f4f6; }
        .quill-dark .ql-editor.ql-blank::before { color: #9ca3af; }
        .quill-dark .ql-toolbar { background-color: #374151; border-color: #4b5563; }
        .quill-dark .ql-container { border-color: #4b5563; }
        .quill-dark .ql-picker { color: #d1d5db; }
      `}</style>
      {label && (
        <label className={`block text-sm font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
          {label}
        </label>
      )}
      <EditorErrorBoundary>
        <ReactQuill 
          ref={ref}
          theme="snow"
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className={className}
        />
      </EditorErrorBoundary>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
});
