import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const plugins = [remarkGfm];
const components = {
  a({ href, children }) {
    return href ? <a href={href} target={href.startsWith('#') ? undefined : '_blank'}
      rel="noopener noreferrer">{children}</a> : <span>{children}</span>;
  },
  table({ children }) {
    return <div className="markdown-table"><table>{children}</table></div>;
  },
};

export default function DoorMarkdown({ text }) {
  return <div className="reward-message reward-markdown">
    <ReactMarkdown skipHtml disallowedElements={['img']} remarkPlugins={plugins} components={components}>{text}</ReactMarkdown>
  </div>;
}
