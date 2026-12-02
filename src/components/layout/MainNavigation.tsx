import { useAppMode, type AppMode } from "../../contexts/AppModeContext";
import { SelahSetLogo } from "../brand/SelahSetLogo";

export type AppSection = "songs" | "favorites" | "repertoire" | "scales" | "collection";

interface MainNavigationProps {
  section: AppSection;
  onNavigate: (section: AppSection) => void;
}

const PUBLIC_ITEMS: Array<{ id: AppSection; label: string; icon: string }> = [
  { id: "songs", label: "Músicas", icon: "♫" },
  { id: "favorites", label: "Favoritos", icon: "☆" },
];
const MINISTRY_ITEMS: Array<{ id: AppSection; label: string; icon: string }> = [
  { id: "repertoire", label: "Repertório & Cultos", icon: "▤" },
  { id: "scales", label: "Escalas", icon: "♧" },
  { id: "collection", label: "Acervo & Cifras", icon: "♫" },
];

export function MainNavigation({ section, onNavigate }: MainNavigationProps) {
  const { mode, setMode, profile, setProfile, members, activeMember, setActiveMemberId } = useAppMode();
  const items = mode === "public" ? PUBLIC_ITEMS : MINISTRY_ITEMS;

  function changeMode(value: string) {
    const nextMode = value as AppMode;
    setMode(nextMode);
    onNavigate(nextMode === "public" ? "songs" : "repertoire");
  }

  return (
    <>
      <header className="app-header">
        <a className="app-brand" href="#/" onClick={(event) => {
          event.preventDefault();
          onNavigate(mode === "public" ? "songs" : "repertoire");
        }} aria-label="SelahSet — início">
          <SelahSetLogo />
        </a>
        <div className="app-header-actions">
          <label className="header-select-label">
            <span className="sr-only">Ambiente</span>
            <select value={mode} onChange={(event) => changeMode(event.target.value)} aria-label="Escolher ambiente">
              <option value="public">Modo Leitor</option>
              <option value="ministry">Área do Ministério</option>
            </select>
          </label>
          <label className="header-select-label profile-select">
            <span className="sr-only">Perfil simulado</span>
            <select value={profile} onChange={(event) => setProfile(event.target.value as "membro" | "lider")} aria-label="Perfil simulado">
              <option value="membro">Membro</option>
              <option value="lider">Líder/Admin</option>
            </select>
          </label>
          {mode === "ministry" && (
            <label className="header-select-label active-member-select">
              <span className="sr-only">Quem sou eu agora</span>
              <select
                value={activeMember?.id ?? ""}
                onChange={(event) => setActiveMemberId(event.target.value)}
                aria-label="Quem sou eu agora (simulação)"
              >
                {members.length === 0 && <option value="">Carregando integrantes…</option>}
                {members.map((member) => <option value={member.id} key={member.id}>{member.nome}</option>)}
              </select>
            </label>
          )}
        </div>
      </header>
      <nav className="main-navigation" aria-label={mode === "public" ? "Navegação pública" : "Navegação do ministério"}>
        {items.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`navigation-item${section === item.id ? " is-active" : ""}`}
            aria-current={section === item.id ? "page" : undefined}
            onClick={() => onNavigate(item.id)}
          >
            <span aria-hidden="true">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
