import { fireEvent, render, screen } from "@testing-library/react";
import { ChatMarkdown } from "./chat-markdown";

describe("ChatMarkdown", () => {
  it("renders common Markdown blocks and preserves plain text", () => {
    render(<ChatMarkdown content={"## Titre\n\nTexte **important** et `code`.\n\n- premier\n- deuxième\n\n> citation"} onCopyCode={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Titre" })).toBeInTheDocument();
    expect(screen.getByText("important").tagName).toBe("STRONG");
    expect(screen.getByText("code").tagName).toBe("CODE");
    expect(screen.getByRole("listitem", { name: "premier" })).toBeInTheDocument();
    expect(screen.getByText("citation")).toBeInTheDocument();
  });

  it("renders fenced code as text and exposes a copy action", () => {
    const onCopyCode = vi.fn();
    render(<ChatMarkdown content={"\`\`\`ts\nconst value = 42;\n\`\`\`"} onCopyCode={onCopyCode} />);

    expect(screen.getByText("const value = 42;")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copier le bloc de code" }));
    expect(onCopyCode).toHaveBeenCalledWith("const value = 42;");
  });

  it("does not create HTML elements from model content or allow unsafe links", () => {
    const { container } = render(<ChatMarkdown content={'<img src=x onerror=alert(1)> [lien](javascript:alert(1))'} onCopyCode={vi.fn()} />);

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("a")).toBeNull();
    expect(screen.getByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument();
  });

  it("allows safe external links with isolation attributes", () => {
    render(<ChatMarkdown content="[documentation](https://example.com/docs)" onCopyCode={vi.fn()} />);

    expect(screen.getByRole("link", { name: "documentation" })).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: "documentation" })).toHaveAttribute("target", "_blank");
  });
});
