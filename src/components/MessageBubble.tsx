import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import type { ChatMessage } from '@/types/electron'

interface Props {
  message: ChatMessage
}

export default function MessageBubble({ message }: Props) {
  const roleLabel =
    message.role === 'user' ? '你' :
    message.role === 'system' ? '系统' : 'AI'

  return (
    <div className={`message ${message.role}`}>
      <div className="message-role">{roleLabel}</div>
      <div className="message-content">
        {message.role === 'system' ? (
          <div style={{ whiteSpace: 'pre-wrap', fontSize: '11px' }}>
            {message.content}
          </div>
        ) : (
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              code({ className, children, ...props }) {
                const match = /language-(\w+)/.exec(className || '')
                const codeStr = String(children).replace(/\n$/, '')
                
                // 判断是否为代码块（有 language 或 inline 检测）
                const nodeProps = props as Record<string, unknown>
                const isInline = !match && !nodeProps.node
                
                if (isInline) {
                  return <code className={className}>{children}</code>
                }

                return (
                  <SyntaxHighlighter
                    style={oneDark}
                    language={match ? match[1] : 'text'}
                    PreTag="div"
                  >
                    {codeStr}
                  </SyntaxHighlighter>
                )
              },
            }}
          >
            {message.content}
          </ReactMarkdown>
        )}
      </div>
    </div>
  )
}
