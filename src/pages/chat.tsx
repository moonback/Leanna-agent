import { ChatWorkspace } from "@/components/chat-workspace";

export function ChatPage() {
  return (
    <div className="space-y-6">
      {/* <div className="page-heading">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight">Discussion IA</h2>
          <p className="text-sm text-muted-foreground">
            Discutez avec Leanna via OpenRouter ou confiez une mission à l’un de vos agents.
          </p>
        </div>
      </div> */}
      <ChatWorkspace />
    </div>
  );
}
