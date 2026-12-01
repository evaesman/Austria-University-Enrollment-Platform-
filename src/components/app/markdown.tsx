import ReactMarkdown from "react-markdown";
import { cn } from "@/lib/utils";

/** Markdown-lite: bold, italics, lists, links. Raw HTML is never rendered. */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("prose prose-sm max-w-none prose-a:text-primary prose-p:my-1 prose-ul:my-1", className)}>
      <ReactMarkdown
        skipHtml
        allowedElements={["p", "strong", "em", "ul", "ol", "li", "a", "br", "code", "h3", "h4", "blockquote"]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target={href?.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
