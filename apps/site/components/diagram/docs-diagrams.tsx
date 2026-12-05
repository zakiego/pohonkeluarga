import { Bot, Container, Database, Globe, KeyRound, Route, Server, ShieldCheck, Users } from "lucide-react"
import type { ReactNode } from "react"
import { Arrow, Diagram, Group, Node } from "./primitives"

// The docs diagrams. Labels stay short: the prose around each diagram carries
// the details. The MDX children are the text description, read by screen
// readers and kept in the markdown export.

type Props = { children: ReactNode }

export function ArchitectureDiagram({ children }: Props) {
  return (
    <Diagram description={children}>
      <Node icon={Globe} title="Browsers and agents" detail="the app, MCP clients" />
      <Arrow />
      <Node icon={Route} title="Your proxy or tunnel" detail="TLS" />
      <Arrow />
      <Group icon={Server} label="Your Docker host">
        <Node icon={Container} title="Pohon Keluarga container" detail="app, site, /api/mcp" />
      </Group>
      <Arrow label="libSQL" />
      <Node icon={Database} title="SQLite database" detail="a local file or a libSQL server" />
    </Diagram>
  )
}

export function McpDiagram({ children }: Props) {
  return (
    <Diagram description={children}>
      <Node icon={Bot} title="Your agent" detail="Claude, or any MCP client" />
      <Arrow label="Bearer token" />
      <Node icon={KeyRound} title="/api/mcp" detail="finds the token's owner" />
      <Arrow />
      <Node icon={ShieldCheck} title="Tree role check" detail="viewer reads, editor writes" />
      <Arrow />
      <Node icon={Users} title="Your trees" detail="the same rules as the app" />
    </Diagram>
  )
}
