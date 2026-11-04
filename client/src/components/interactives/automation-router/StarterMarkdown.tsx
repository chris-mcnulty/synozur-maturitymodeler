import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

function isSafeHttpsUrl(href: string | undefined): href is string {
  if (!href) return false;
  try {
    return new URL(href, "https://orion.invalid").protocol === "https:";
  } catch {
    return false;
  }
}

const markdownComponents: Components = {
  h1: ({ children }) => <h1 className="mb-4 text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-3 mt-7 text-xl font-semibold leading-tight tracking-tight first:mt-0 sm:text-2xl">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-2 mt-5 text-lg font-semibold leading-snug first:mt-0">{children}</h3>,
  h4: ({ children }) => <h4 className="mb-2 mt-4 font-semibold">{children}</h4>,
  p: ({ children }) => <p className="whitespace-pre-wrap break-words text-sm leading-7 sm:text-base">{children}</p>,
  ul: ({ children }) => <ul className="my-3 list-disc space-y-1.5 break-words ps-6 text-sm leading-7 sm:text-base">{children}</ul>,
  ol: ({ children }) => <ol className="my-3 list-decimal space-y-1.5 break-words ps-6 text-sm leading-7 sm:text-base">{children}</ol>,
  li: ({ children }) => <li className="ps-1">{children}</li>,
  blockquote: ({ children }) => <blockquote className="my-4 border-s-2 border-primary/35 ps-4 text-muted-foreground">{children}</blockquote>,
  hr: () => <hr className="my-6 border-border/80" />,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  a: ({ href, children }) => isSafeHttpsUrl(href) ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">{children}</a>
  ) : <span className="break-words">{children}</span>,
  code: ({ children, className }) => {
    const block = !!className;
    return block
      ? <code className="block whitespace-pre-wrap break-words font-mono text-[0.8rem] leading-6">{children}</code>
      : <code className="break-words rounded bg-muted px-1.5 py-0.5 font-mono text-[0.82em]">{children}</code>;
  },
  pre: ({ children }) => <pre className="my-4 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-muted/70 p-4 text-sm leading-6">{children}</pre>,
  table: ({ children }) => <div className="my-4 max-w-full overflow-x-auto rounded-lg border border-border/80"><table className="w-full border-collapse text-left text-sm">{children}</table></div>,
  thead: ({ children }) => <thead className="bg-muted/70">{children}</thead>,
  th: ({ children }) => <th className="border-b border-border px-3 py-2 text-start font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-b border-border/70 px-3 py-2 align-top">{children}</td>,
};

export function StarterMarkdown({ children }: { children: string }) {
  return (
    <div className="min-w-0 max-w-full break-words [overflow-wrap:anywhere]">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
