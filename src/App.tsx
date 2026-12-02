import { useEffect, useMemo, useState } from "react";
import { MainNavigation, type AppSection } from "./components/layout/MainNavigation";
import { SplashScreen } from "./components/brand/SplashScreen";
import { SelahSetLogo } from "./components/brand/SelahSetLogo";
import { SongEditorModal } from "./components/ministry/SongEditorModal";
import { SongDetailPage } from "./pages/SongDetailPage";
import { ServicePlansPage } from "./pages/ministry/ServicePlansPage";
import { SchedulesPage } from "./pages/ministry/SchedulesPage";
import { AppModeProvider, useAppMode } from "./contexts/AppModeContext";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { AuthModal } from "./components/auth/AuthModal";
import { songRepository } from "./services/songService";
import type { Song } from "./types/cantus";
import "./app.css";

type Theme = "claro" | "escuro" | "alto-contraste";
const FAVORITES_KEY = "cantus-favoritos";
const THEME_KEY = "cantus-tema";
const THEMES: Theme[] = ["claro", "escuro", "alto-contraste"];
const THEME_LABEL: Record<Theme, string> = {
  claro: "Claro",
  escuro: "Escuro",
  "alto-contraste": "Alto contraste",
};

function readFavorites(): Set<number> {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return new Set();
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values) || values.some((value) => !Number.isInteger(value))) {
      throw new TypeError("Formato de favoritos inválido.");
    }
    return new Set(values as number[]);
  } catch (error) {
    console.error("Não foi possível ler os favoritos do SelahSet.", error);
    return new Set();
  }
}

function App() {
  const { mode, canManage } = useAppMode();
  const {
    user,
    firebaseAvailable,
    firebaseConfigured,
    migrationError,
    signOutUser,
    retryMigration,
  } = useAuth();
  const [section, setSection] = useState<AppSection>(mode === "public" ? "songs" : "repertoire");
  const [songs, setSongs] = useState<Song[]>([]);
  const [favorites, setFavorites] = useState<Set<number>>(readFavorites);
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [sectionFilter, setSectionFilter] = useState<"todos" | "hino" | "cantico">("todos");
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const stored = localStorage.getItem(THEME_KEY) as Theme | null;
      return stored && THEMES.includes(stored) ? stored : "claro";
    } catch (error) {
      console.error("Não foi possível ler o tema salvo.", error);
      return "claro";
    }
  });
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [message, setMessage] = useState("");
  const [installPrompt, setInstallPrompt] = useState<Event & { prompt?: () => Promise<void>; userChoice?: Promise<{ outcome: string }> } | null>(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [serviceSchedulePlanId, setServiceSchedulePlanId] = useState<string | null>(null);
  const [songsLoaded, setSongsLoaded] = useState(false);
  const [splashElapsed, setSplashElapsed] = useState(false);

  useEffect(() => {
    if (!user && !firebaseAvailable && firebaseConfigured) {
      setMessage("O Firebase não pôde ser inicializado. O SelahSet continua usando o armazenamento deste dispositivo.");
    }
  }, [firebaseAvailable, firebaseConfigured, user]);

  useEffect(() => {
    let active = true;
    songRepository.getAllSongs().then((items) => {
      if (active) {
        setSongs(items);
        setSongsLoaded(true);
      }
    }).catch((error: unknown) => {
      console.error("Não foi possível carregar o hinário.", error);
      if (active) {
        setMessage("Não foi possível carregar as músicas locais. Verifique o armazenamento do navegador e atualize a página.");
        setSongsLoaded(true);
      }
    });
    function syncSongFromHash() {
      const match = window.location.hash.match(/^#\/musica\/(\d+)$/);
      if (!match) {
        setSelectedSong(null);
        return;
      }
      songRepository.getSongByNumber(Number(match[1])).then((song) => {
        if (active) setSelectedSong(song ?? null);
      }).catch((error: unknown) => {
        console.error("Não foi possível abrir a música da rota.", error);
        if (active) setMessage("Não foi possível abrir essa música.");
      });
    }
    window.addEventListener("hashchange", syncSongFromHash);
    syncSongFromHash();
    return () => {
      active = false;
      window.removeEventListener("hashchange", syncSongFromHash);
    };
  }, [user?.uid, firebaseAvailable, firebaseConfigured]);

  useEffect(() => {
    const timeout = window.setTimeout(() => setSplashElapsed(true), 800);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      "content",
      theme === "escuro" ? "#0f172a" : theme === "alto-contraste" ? "#000000" : "#f6f7f5"
    );
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (error) {
      console.error("Não foi possível salvar o tema do SelahSet.", error);
    }
  }, [theme]);

  useEffect(() => {
    function onBeforeInstall(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as typeof installPrompt);
    }
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isIos && !isStandalone) setShowInstallHelp(true);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
        .catch((error: unknown) => console.error("Não foi possível registrar o service worker.", error));
    }
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  const subjects = useMemo(() => {
    const all = new Set<string>();
    for (const song of songs) for (const item of song.assuntos ?? []) all.add(`${item.grupo} / ${item.subgrupo}`);
    return [...all].sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
  }, [songs]);

  const filteredSongs = useMemo(() => {
    const normalizedQuery = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
    return songs.filter((song) => {
      if (section === "favorites" && !favorites.has(song.numero)) return false;
      if (sectionFilter !== "todos" && section !== "favorites" && song.secao !== sectionFilter) return false;
      if (subject && !(song.assuntos ?? []).some((item) => `${item.grupo} / ${item.subgrupo}` === subject)) return false;
      if (!normalizedQuery) return true;
      return `${song.numero} ${song.titulo} ${song.blocos.flatMap((block) => block.linhas).join(" ")}`
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").includes(normalizedQuery);
    }).sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR", { sensitivity: "base" }));
  }, [songs, query, section, sectionFilter, favorites, subject]);

  function navigate(nextSection: AppSection) {
    setSection(nextSection);
    setSelectedSong(null);
    setQuery("");
    setSubject("");
    setSectionFilter("todos");
    if (window.location.hash) history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  function openSong(song: Song) {
    setSelectedSong(song);
    window.location.hash = `/musica/${song.numero}`;
    window.scrollTo(0, 0);
  }

  function toggleFavorite(number: number) {
    const next = new Set(favorites);
    if (next.has(number)) next.delete(number);
    else next.add(number);
    setFavorites(next);
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify([...next]));
    } catch (error) {
      console.error("Não foi possível salvar os favoritos.", error);
      setMessage("Não foi possível salvar seus favoritos neste navegador.");
    }
  }

  async function saveSong(song: Song) {
    const saved = await songRepository.saveSong(song);
    const updatedSongs = await songRepository.getAllSongs();
    setSongs(updatedSongs);
    setSelectedSong(saved);
    setEditingSong(null);
    setMessage(user ? "Música e arranjo sincronizados com sua conta." : "Música e arranjo salvos neste dispositivo.");
  }

  async function signOut() {
    try {
      await signOutUser();
      setMessage("Você saiu da conta. Seus dados locais continuam disponíveis neste dispositivo.");
    } catch (error) {
      console.error("Não foi possível sair da conta do SelahSet.", error);
      setMessage("Não foi possível sair da conta. Tente novamente.");
    }
  }

  function createSong() {
    if (!canManage) return;
    const number = Math.max(516, ...songs.map((item) => item.numero)) + 1;
    setEditingSong({
      numero: number,
      secao: "cantico",
      titulo: "",
      autor: null,
      ano: null,
      tom: null,
      titulo_original: null,
      referencia_biblica: null,
      outros_hinarios: [],
      assuntos: [],
      blocos: [],
      cifra: null,
      arranjos: [],
      customizada: true,
    });
  }

  async function installApp() {
    if (!installPrompt?.prompt) {
      setShowInstallHelp(true);
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === "accepted") setInstallPrompt(null);
    } catch (error) {
      console.error("Não foi possível iniciar a instalação do SelahSet.", error);
      setMessage("Não foi possível iniciar a instalação. Tente novamente pelo menu do navegador.");
    }
  }

  function cycleTheme() {
    setTheme((current) => THEMES[(THEMES.indexOf(current) + 1) % THEMES.length]);
  }

  const isLibrary = section === "songs" || section === "favorites" || section === "collection";
  const title = section === "favorites" ? "Favoritos" : section === "collection" ? "Acervo & Cifras" : "Músicas";

  return (
    <div className="app-shell">
      <MainNavigation section={section} onNavigate={navigate} />
      <div className="top-tools">
        <button type="button" className="theme-button" onClick={cycleTheme} aria-label={`Tema ${THEME_LABEL[theme]}, alterar tema`}>
          ◐ <span>{THEME_LABEL[theme]}</span>
        </button>
        {firebaseAvailable && (user
          ? <button type="button" className="account-button" onClick={() => void signOut()}>{user.email ?? "Conta"} · Sair</button>
          : <button type="button" className="account-button" onClick={() => setShowAuthModal(true)}>Entrar / criar conta</button>)}
        {(installPrompt || showInstallHelp) && <button type="button" className="install-app-button" onClick={() => void installApp()}>↓ Instalar App</button>}
      </div>
      {(!firebaseConfigured || !firebaseAvailable || (!user && firebaseAvailable)) && (
        <div className="connection-banner" role="status">
          {user ? "Modo local/offline: seus dados ficam neste dispositivo." : "Modo local: seus dados ficam neste dispositivo."}
          {firebaseConfigured && !firebaseAvailable && " Não foi possível inicializar o Firebase."}
          {firebaseAvailable && !user && <> <button type="button" onClick={() => setShowAuthModal(true)}>Entrar para sincronizar</button></>}
        </div>
      )}
      {migrationError && (
        <div className="connection-banner connection-banner-error" role="alert">
          {migrationError}
          <button type="button" onClick={() => void retryMigration().catch(() => undefined)}>Tentar novamente</button>
        </div>
      )}
      {message && <div className="app-message" role="status">{message}<button type="button" onClick={() => setMessage("")} aria-label="Fechar mensagem">×</button></div>}

      {selectedSong ? (
        <SongDetailPage
          key={`${selectedSong.numero}-${selectedSong.arranjos?.length ?? 0}`}
          song={selectedSong}
          isFavorite={favorites.has(selectedSong.numero)}
          onBack={() => navigate(mode === "ministry" ? "collection" : "songs")}
          onEdit={() => setEditingSong(selectedSong)}
          onToggleFavorite={() => toggleFavorite(selectedSong.numero)}
        />
      ) : isLibrary ? (
        <main className="page-content library-page">
          <section className="page-intro">
            <p className="eyebrow">{mode === "public" ? "SEU HINÁRIO" : "GESTÃO DO MINISTÉRIO"}</p>
            <h1>{title}</h1>
            <p>{section === "favorites" ? "Suas músicas favoritas, salvas neste dispositivo." : "Encontre músicas e consulte seus arranjos."}</p>
          </section>
          <div className="library-tabs" role="tablist" aria-label="Filtrar por tipo">
                    {section !== "favorites" && (["todos", "hino", "cantico"] as const).map((filter) => (
                      <button type="button" role="tab" aria-selected={sectionFilter === filter} className={sectionFilter === filter ? "is-active" : ""} key={filter} onClick={() => setSectionFilter(filter)}>
                        {filter === "todos" ? "Todos" : filter === "hino" ? "Hinos" : "Cânticos"}
                      </button>
                    ))}
          </div>
          <div className="library-filters">
            <label className="search-field">
              <span aria-hidden="true">⌕</span>
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por número, título ou letra" aria-label="Buscar músicas" />
            </label>
            <select value={subject} onChange={(event) => setSubject(event.target.value)} aria-label="Filtrar por assunto">
              <option value="">Todos os assuntos</option>
              {subjects.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            {mode === "ministry" && canManage && <button type="button" className="primary-button add-song-button" onClick={createSong}>+ Nova música</button>}
          </div>
          <div className="results-caption"><h2>{section === "favorites" ? "Suas favoritas" : "Todas as músicas"}</h2><span>{filteredSongs.length} músicas</span></div>
          <div className="song-list">
            {filteredSongs.length === 0 ? (
              <div className="empty-state"><strong>{section === "favorites" ? "Seus favoritos aparecem aqui" : "Nenhuma música encontrada"}</strong><p>{section === "favorites" ? "Toque na estrela de uma música para salvá-la." : "Tente ajustar a busca ou o filtro de assunto."}</p></div>
            ) : filteredSongs.map((song) => (
              <article className="song-row" key={song.numero}>
                <button className="song-link" type="button" onClick={() => openSong(song)}>
                  <span className="song-title">{song.titulo}</span>
                  <span className="song-meta">Nº {String(song.numero).padStart(3, "0")} · {song.secao === "hino" ? "Hino" : "Cântico"} · Tom {song.tom || "—"}{song.arranjos?.length ? ` · ${song.arranjos.length} arranjo(s)` : ""}</span>
                </button>
                <button className={`favorite-button${favorites.has(song.numero) ? " is-favorite" : ""}`} type="button" onClick={() => toggleFavorite(song.numero)} aria-label={favorites.has(song.numero) ? `Remover ${song.titulo} dos favoritos` : `Adicionar ${song.titulo} aos favoritos`} aria-pressed={favorites.has(song.numero)}>☆</button>
              </article>
            ))}
          </div>
        </main>
      ) : section === "repertoire" ? (
        <ServicePlansPage songs={songs} onManageSchedule={(planId) => {
          setServiceSchedulePlanId(planId);
          navigate("scales");
        }} />
      ) : (
        <SchedulesPage initialServicePlanId={serviceSchedulePlanId} />
      )}
      <footer className="app-footer">SelahSet <span>·</span> Hinário digital</footer>
      {editingSong && canManage && <SongEditorModal song={editingSong} onClose={() => setEditingSong(null)} onSave={saveSong} />}
      {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} />}
      {showInstallHelp && !installPrompt && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowInstallHelp(false);
        }}>
          <section className="install-help" role="dialog" aria-modal="true" aria-labelledby="install-help-title">
            <button type="button" className="icon-button" onClick={() => setShowInstallHelp(false)} aria-label="Fechar instruções">×</button>
            <span className="placeholder-icon" aria-hidden="true">↓</span>
            <div className="install-brand"><SelahSetLogo variant="large" /></div>
            <h2 id="install-help-title">Instale o SelahSet</h2>
            <p>Adicione o hinário à tela inicial para abrir como um aplicativo e usar mesmo sem internet.</p>
            <ol>
              <li>Toque em <strong>Compartilhar</strong> no Safari.</li>
              <li>Escolha <strong>Adicionar à Tela de Início</strong>.</li>
            </ol>
            <button type="button" className="primary-button" onClick={() => setShowInstallHelp(false)}>Entendi</button>
          </section>
        </div>
      )}
      {(!songsLoaded || !splashElapsed) && <SplashScreen />}
    </div>
  );
}

export default function AppRoot() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}

function AuthenticatedApp() {
  const { authReady, user } = useAuth();
  if (!authReady) return <SplashScreen />;
  return (
    <AppModeProvider key={user?.uid ?? "local"}>
      <App key={user?.uid ?? "local"} />
    </AppModeProvider>
  );
}
