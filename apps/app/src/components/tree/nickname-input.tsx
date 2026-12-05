import { XIcon } from "lucide-react"
import { useState } from "react"
import { useT } from "@/i18n/context"
import { cn } from "cn"

const MAX = 20

// A list of nicknames typed one at a time: Enter or a comma adds the one being
// typed, Backspace on an empty box removes the last. Leaving the box keeps
// whatever was typed, so pressing Save never drops a nickname.
export function NicknameInput({ id, value, onChange }: { id: string; value: string[]; onChange: (next: string[]) => void }) {
  const { t } = useT()
  const [draft, setDraft] = useState("")

  const commit = (text = draft) => {
    const name = text.trim()
    setDraft("")
    if (!name || value.length >= MAX || value.some((n) => n.toLowerCase() === name.toLowerCase())) return
    onChange([...value, name])
  }

  return (
    <div
      className={cn(
        "flex min-h-8 w-full flex-wrap items-center gap-1 rounded-lg border border-input bg-transparent px-1 py-1 transition-colors dark:bg-input/30",
        "has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/50",
      )}
    >
      {value.map((name, i) => (
        <span
          key={name}
          className="inline-flex h-6 max-w-full items-center gap-0.5 rounded-md bg-secondary pr-0.5 pl-2 text-sm text-secondary-foreground"
        >
          <span className="truncate">{name}</span>
          <button
            type="button"
            aria-label={t("person.removeNickname", { name })}
            onClick={() => onChange(value.filter((_, j) => j !== i))}
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <XIcon className="size-3.5" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        maxLength={60}
        placeholder={value.length ? "" : t("person.nicknamePlaceholder")}
        onChange={(e) => {
          const text = e.target.value
          if (text.endsWith(",")) commit(text.slice(0, -1))
          else setDraft(text)
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && draft.trim()) {
            e.preventDefault()
            commit()
          } else if (e.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1))
          }
        }}
        onBlur={() => commit()}
        className="h-6 min-w-24 flex-1 bg-transparent px-1.5 text-base outline-none placeholder:text-muted-foreground md:text-sm"
      />
    </div>
  )
}
