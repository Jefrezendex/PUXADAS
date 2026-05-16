import { useState, useRef, useEffect } from "react";

const maskCpf = (v = "") =>
  v.replace(/\D/g, "").slice(0, 11)
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");

const onlyDigits = (v = "") => v.replace(/\D/g, "");

function validCpf(cpf) {
  const d = onlyDigits(cpf);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  let s = 0;
  for (let i = 0; i < 9; i++) s += +d[i] * (10 - i);
  let r = (s * 10) % 11; if (r === 10 || r === 11) r = 0;
  if (r !== +d[9]) return false;
  s = 0;
  for (let i = 0; i < 10; i++) s += +d[i] * (11 - i);
  r = (s * 10) % 11; if (r === 10 || r === 11) r = 0;
  return r === +d[10];
}

async function askClaude(cpf) {
  const digits = onlyDigits(cpf);
  const prompt = `Você é um assistente especializado em dados públicos brasileiros.

Pesquise na web informações públicas sobre o CPF: ${digits} (${maskCpf(cpf)})

Busque em fontes públicas abertas:
- Nome do titular (Receita Federal, diários oficiais, portais gov)
- Situação cadastral
- Vínculos com CNPJs (sócios, representantes)
- Processos judiciais públicos
- Contratos e licitações públicas
- Portais de transparência

Responda SOMENTE com um objeto JSON válido (sem markdown, sem texto extra):

{
  "cpf": "${digits}",
  "nome": "Nome completo ou null",
  "situacaoCadastral": "Regular/Suspensa/Cancelada/Pendente/Falecido/Desconhecida",
  "dataNascimento": "DD/MM/AAAA ou null",
  "empresas": [{"cnpj":"","razaoSocial":"","cargo":"","situacao":"","dataEntrada":""}],
  "processosPublicos": [{"tribunal":"","numero":"","tipo":"","descricao":""}],
  "contratosPublicos": [{"orgao":"","valor":"","descricao":"","ano":""}],
  "fontesConsultadas": ["url1"],
  "observacoes": "texto ou null",
  "confiabilidade": "alta/media/baixa",
  "resumo": "resumo em 1-2 frases"
}`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Erro ${res.status}`);
  }

  const data = await res.json();
  const text = data.content.filter(b => b.type === "text").map(b => b.text).join("");
  const clean = text.replace(/```json|```/gi, "").trim();
  const s = clean.indexOf("{"), e = clean.lastIndexOf("}");
  if (s === -1) throw new Error("Resposta inesperada da IA.");
  return JSON.parse(clean.slice(s, e + 1));
}

// ── Loading steps ──────────────────────────────────────────────────────────────
const STEPS = [
  "Inicializando protocolo...",
  "Conectando às bases públicas...",
  "Consultando Receita Federal...",
  "Varredura em diários oficiais...",
  "Cruzando dados de CNPJ...",
  "Analisando portais de transparência...",
  "Compilando resultados...",
];

function LoadingTerminal() {
  const [lines, setLines] = useState([STEPS[0]]);
  const [step, setStep] = useState(1);
  useEffect(() => {
    if (step >= STEPS.length) return;
    const t = setTimeout(() => {
      setLines(l => [...l, STEPS[step]]);
      setStep(s => s + 1);
    }, 480 + Math.random() * 280);
    return () => clearTimeout(t);
  }, [step]);
  return (
    <div className="rounded-2xl border border-green-900/30 bg-black/70 p-5 space-y-2.5">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-green-900/20">
        <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />
        <span className="text-green-600 text-xs font-mono tracking-widest uppercase">Sistema em execução</span>
      </div>
      {lines.map((l, i) => (
        <div key={i} className="flex items-start gap-3">
          <span className="text-green-700 text-xs font-mono shrink-0 mt-0.5">[{String(i + 1).padStart(2, "0")}]</span>
          <span className={`font-mono text-sm ${i === lines.length - 1 ? "text-green-400" : "text-green-700"}`}>{l}</span>
          {i === lines.length - 1 && step < STEPS.length && (
            <span className="text-green-400 animate-blink font-mono">▮</span>
          )}
          {i < lines.length - 1 && <span className="text-green-800 font-mono text-xs ml-auto">OK</span>}
        </div>
      ))}
    </div>
  );
}

// ── Badge ──────────────────────────────────────────────────────────────────────
function Badge({ children, color = "green" }) {
  const map = {
    green: "border-green-500/30 bg-green-500/10 text-green-400",
    yellow: "border-yellow-500/30 bg-yellow-500/10 text-yellow-400",
    red: "border-red-500/30 bg-red-500/10 text-red-400",
    zinc: "border-zinc-600/30 bg-zinc-800/40 text-zinc-400",
    blue: "border-blue-500/30 bg-blue-500/10 text-blue-400",
    orange: "border-orange-500/30 bg-orange-500/10 text-orange-400",
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border tracking-wider ${map[color]}`}>
      {children}
    </span>
  );
}

function sitColor(s = "") {
  const v = s.toLowerCase();
  if (v.includes("regular")) return "green";
  if (v.includes("suspensa") || v.includes("pendente")) return "yellow";
  if (v.includes("cancelada") || v.includes("nula")) return "red";
  if (v.includes("falecido")) return "zinc";
  return "zinc";
}

// ── Section ────────────────────────────────────────────────────────────────────
function Sect({ label, count, children }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="border border-green-900/25 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-green-950/20 hover:bg-green-950/30 transition-colors text-left"
      >
        <div className="flex items-center gap-2.5">
          <span className="text-green-700 font-mono text-xs">{"//"}</span>
          <span className="text-green-500/70 text-xs font-mono uppercase tracking-widest">{label}</span>
          {count > 0 && (
            <span className="w-5 h-5 flex items-center justify-center rounded-full bg-green-900/40 text-green-500 text-[10px] font-bold">{count}</span>
          )}
        </div>
        <span className={`text-green-800 font-mono text-sm transition-transform ${open ? "rotate-90" : ""}`}>{">"}</span>
      </button>
      {open && <div className="p-4">{children}</div>}
    </div>
  );
}

// ── Result ─────────────────────────────────────────────────────────────────────
function ResultCard({ data }) {
  const [showJson, setShowJson] = useState(false);
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const confColor = { alta: "green", media: "yellow", baixa: "red" }[data.confiabilidade] || "zinc";

  return (
    <div className="space-y-3 animate-rise">
      {/* Hero card */}
      <div className="relative overflow-hidden rounded-2xl border border-green-900/40 bg-zinc-950">
        <div style={{ position:"absolute", top:0, right:0, width:"300px", height:"200px",
          background:"radial-gradient(ellipse at 100% 0%, rgba(0,255,80,0.06), transparent)" }} />
        <div className="relative p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div className="flex-1 min-w-0">
              <p className="text-green-700 text-[10px] font-mono tracking-[0.25em] uppercase mb-2">registro localizado</p>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-none">
                {data.nome || <span className="text-zinc-700 italic font-normal text-xl">nome não encontrado</span>}
              </h2>
              <p className="text-green-600/40 font-mono text-sm mt-2 tracking-widest">{maskCpf(data.cpf)}</p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <Badge color={sitColor(data.situacaoCadastral)}>{data.situacaoCadastral || "Desconhecida"}</Badge>
              <Badge color={confColor}>confiança {data.confiabilidade || "—"}</Badge>
            </div>
          </div>

          {data.resumo && (
            <div className="bg-black/50 border border-green-900/20 rounded-xl px-4 py-3">
              <p className="text-zinc-400 text-sm font-mono leading-relaxed">{data.resumo}</p>
            </div>
          )}

          {/* Stats row */}
          <div className="flex flex-wrap gap-2 mt-4">
            {data.dataNascimento && (
              <div className="flex-1 min-w-fit bg-black/40 border border-zinc-800/50 rounded-xl px-3 py-2.5">
                <p className="text-zinc-700 text-[10px] font-mono uppercase tracking-widest mb-1">nascimento</p>
                <p className="text-green-400 font-mono text-sm font-bold">{data.dataNascimento}</p>
              </div>
            )}
            {data.empresas?.length > 0 && (
              <div className="flex-1 min-w-fit bg-black/40 border border-blue-900/30 rounded-xl px-3 py-2.5">
                <p className="text-zinc-700 text-[10px] font-mono uppercase tracking-widest mb-1">vínculos</p>
                <p className="text-blue-400 font-mono text-sm font-bold">{data.empresas.length} empresa{data.empresas.length > 1 ? "s" : ""}</p>
              </div>
            )}
            {data.processosPublicos?.length > 0 && (
              <div className="flex-1 min-w-fit bg-black/40 border border-yellow-900/30 rounded-xl px-3 py-2.5">
                <p className="text-zinc-700 text-[10px] font-mono uppercase tracking-widest mb-1">processos</p>
                <p className="text-yellow-400 font-mono text-sm font-bold">{data.processosPublicos.length} encontrado{data.processosPublicos.length > 1 ? "s" : ""}</p>
              </div>
            )}
            {data.contratosPublicos?.length > 0 && (
              <div className="flex-1 min-w-fit bg-black/40 border border-orange-900/30 rounded-xl px-3 py-2.5">
                <p className="text-zinc-700 text-[10px] font-mono uppercase tracking-widest mb-1">contratos</p>
                <p className="text-orange-400 font-mono text-sm font-bold">{data.contratosPublicos.length} contrato{data.contratosPublicos.length > 1 ? "s" : ""}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Empresas */}
      {data.empresas?.length > 0 && (
        <Sect label="vínculos societários" count={data.empresas.length}>
          <div className="space-y-2.5">
            {data.empresas.map((e, i) => (
              <div key={i} className="bg-black/40 border border-zinc-800/40 rounded-xl px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-bold text-sm leading-tight">{e.razaoSocial}</p>
                    <p className="text-green-700 font-mono text-xs mt-1">{e.cnpj}</p>
                    {e.dataEntrada && <p className="text-zinc-600 text-xs mt-0.5">entrada: {e.dataEntrada}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 justify-end shrink-0">
                    {e.cargo && <Badge color="blue">{e.cargo}</Badge>}
                    {e.situacao && <Badge color={e.situacao?.toLowerCase().includes("ativa") ? "green" : "red"}>{e.situacao}</Badge>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Sect>
      )}

      {/* Processos */}
      {data.processosPublicos?.length > 0 && (
        <Sect label="processos públicos" count={data.processosPublicos.length}>
          <div className="space-y-2.5">
            {data.processosPublicos.map((p, i) => (
              <div key={i} className="bg-black/40 border border-yellow-900/20 rounded-xl px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  {p.tribunal && <Badge color="yellow">{p.tribunal}</Badge>}
                  {p.tipo && <Badge color="zinc">{p.tipo}</Badge>}
                </div>
                {p.numero && <p className="text-zinc-500 font-mono text-xs mb-1">{p.numero}</p>}
                {p.descricao && <p className="text-zinc-300 text-sm leading-relaxed">{p.descricao}</p>}
              </div>
            ))}
          </div>
        </Sect>
      )}

      {/* Contratos */}
      {data.contratosPublicos?.length > 0 && (
        <Sect label="contratos públicos" count={data.contratosPublicos.length}>
          <div className="space-y-2.5">
            {data.contratosPublicos.map((c, i) => (
              <div key={i} className="bg-black/40 border border-orange-900/20 rounded-xl px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <p className="text-orange-300 font-semibold text-sm">{c.orgao}</p>
                  {c.valor && <span className="text-green-400 font-mono text-sm font-black">{c.valor}</span>}
                </div>
                {c.descricao && <p className="text-zinc-400 text-sm">{c.descricao}</p>}
                {c.ano && <p className="text-zinc-700 text-xs font-mono mt-1">{c.ano}</p>}
              </div>
            ))}
          </div>
        </Sect>
      )}

      {/* Observações */}
      {data.observacoes && (
        <Sect label="observações" count={0}>
          <p className="text-zinc-400 text-sm font-mono leading-relaxed">{data.observacoes}</p>
        </Sect>
      )}

      {/* Fontes */}
      {data.fontesConsultadas?.length > 0 && (
        <Sect label="fontes consultadas" count={data.fontesConsultadas.length}>
          <div className="space-y-1.5">
            {data.fontesConsultadas.map((f, i) => (
              <p key={i} className="text-green-800 text-xs font-mono break-all hover:text-green-600 transition-colors cursor-default">{f}</p>
            ))}
          </div>
        </Sect>
      )}

      {/* JSON toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-2 px-1 pt-1">
        <p className="text-zinc-800 text-[11px] font-mono">// IA · apenas dados de acesso público</p>
        <div className="flex gap-2">
          <button onClick={() => setShowJson(v => !v)}
            className={`px-3 py-1.5 text-xs font-mono border rounded-lg transition-all ${showJson ? "border-green-700/50 bg-green-900/20 text-green-500" : "border-zinc-800 bg-zinc-900 text-zinc-600 hover:text-zinc-400"}`}>
            {showJson ? "ocultar JSON" : "ver JSON"}
          </button>
          <button onClick={copy}
            className="px-3 py-1.5 text-xs font-mono border border-zinc-800 bg-zinc-900 text-zinc-600 hover:text-zinc-400 rounded-lg transition-all">
            {copied ? "✓ copiado" : "copiar JSON"}
          </button>
        </div>
      </div>
      {showJson && (
        <pre className="bg-black border border-green-900/20 rounded-xl p-4 text-xs text-green-600/60 font-mono overflow-auto max-h-72 leading-relaxed">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </div>
  );
}

// ── App ────────────────────────────────────────────────────────────────────────
export default function App() {
  const [input, setInput] = useState("");
  const [state, setState] = useState("idle");
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");
  const inputRef = useRef(null);

  const go = async () => {
    const d = onlyDigits(input);
    if (d.length !== 11) { setErr("CPF deve ter 11 dígitos."); return; }
    if (!validCpf(input)) { setErr("CPF inválido — verifique os dígitos."); return; }
    setErr(""); setState("loading"); setResult(null);
    try {
      const data = await askClaude(input);
      setResult(data); setState("done");
    } catch (e) {
      setErr(e.message || "Erro desconhecido."); setState("error");
    }
  };

  const reset = () => { setInput(""); setState("idle"); setResult(null); setErr(""); inputRef.current?.focus(); };

  return (
    <div className="min-h-screen" style={{ background:"#020204", fontFamily:"'Courier New', Courier, monospace", color:"#e4e4e7" }}>
      {/* CRT scanlines */}
      <div className="pointer-events-none fixed inset-0 z-0"
        style={{ backgroundImage:"repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(0,255,80,0.012) 3px, rgba(0,255,80,0.012) 4px)" }} />

      <div className="relative z-10 max-w-xl mx-auto px-4 py-12">

        {/* Header */}
        <header className="text-center mb-10">
          <div className="inline-block relative mb-5">
            <div style={{ position:"absolute", inset:"-24px", borderRadius:"50%",
              background:"radial-gradient(ellipse, rgba(0,255,80,0.1), transparent)", filter:"blur(8px)" }} />
            <div className="relative border border-green-900/50 rounded-2xl px-8 py-5 bg-black/80 backdrop-blur">
              <p className="text-green-700 text-[10px] tracking-[0.35em] uppercase mb-2 font-mono">sistema de consulta</p>
              <div className="text-5xl sm:text-6xl font-black tracking-tighter leading-none">
                <span className="text-white">PUXADAS</span><br />
                <span className="text-green-400">DO JEFF</span>
              </div>
              <div className="mt-3 flex items-center justify-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                <span className="text-green-700 text-[10px] font-mono tracking-[0.2em]">IA COM WEB SEARCH · FONTES PÚBLICAS</span>
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              </div>
            </div>
          </div>
          <p className="text-zinc-700 text-xs font-mono">insira o CPF — sem credenciais, sem configuração</p>
        </header>

        {/* Input */}
        <div className="mb-6">
          <div className="relative group mb-2">
            <div className="absolute -inset-px rounded-2xl transition-all duration-300 opacity-0 group-focus-within:opacity-100"
              style={{ background:"linear-gradient(135deg,rgba(0,255,80,0.25),rgba(0,120,40,0.08))", filter:"blur(2px)" }} />
            <div className="relative bg-black border border-zinc-800/80 group-focus-within:border-green-900 rounded-2xl overflow-hidden transition-all">
              <div className="flex items-center gap-3 px-5 py-4">
                <span className="text-green-700 font-mono text-base shrink-0 select-none">$</span>
                <input
                  ref={inputRef}
                  value={input}
                  onChange={e => { setInput(maskCpf(e.target.value)); setErr(""); }}
                  onKeyDown={e => e.key === "Enter" && state !== "loading" && go()}
                  placeholder="000.000.000-00"
                  maxLength={14}
                  disabled={state === "loading"}
                  className="flex-1 bg-transparent text-3xl font-mono text-green-300 placeholder-zinc-900 focus:outline-none tracking-[0.15em] caret-green-500 disabled:opacity-50"
                />
                {input && state !== "loading" && (
                  <button onClick={reset} className="text-zinc-800 hover:text-zinc-500 font-mono text-xl transition-colors shrink-0">×</button>
                )}
              </div>
              <button
                onClick={go}
                disabled={state === "loading"}
                className="w-full py-4 font-black text-sm tracking-[0.2em] uppercase transition-all active:scale-[0.99] disabled:cursor-not-allowed"
                style={{
                  background: state === "loading" ? "rgba(0,60,20,0.4)" : "rgba(0,200,60,1)",
                  color: state === "loading" ? "rgba(0,180,60,0.4)" : "#000",
                  boxShadow: state !== "loading" ? "0 0 40px rgba(0,255,80,0.2)" : "none",
                }}
              >
                {state === "loading" ? "▮ pesquisando..." : "executar consulta ▶"}
              </button>
            </div>
          </div>
          {err && (
            <p className="text-red-500/80 text-xs font-mono px-1 flex items-center gap-2">
              <span className="text-red-700">{"[ERR]"}</span>{err}
            </p>
          )}
        </div>

        {state === "loading" && <LoadingTerminal />}
        {state === "done" && result && <ResultCard data={result} />}

        {state === "idle" && (
          <div className="py-20 text-center space-y-3">
            <p className="text-zinc-900 font-mono text-4xl select-none">{"_"}</p>
            <p className="text-zinc-800 text-[11px] font-mono tracking-[0.3em]">AGUARDANDO INPUT</p>
          </div>
        )}

        <footer className="mt-14 text-center space-y-1 text-zinc-800 text-[11px] font-mono">
          <p>PUXADAS DO JEFF v3.0 · Claude AI + Web Search</p>
          <p>consulta apenas fontes abertas · uso responsável</p>
        </footer>
      </div>

      <style>{`
        @keyframes rise { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        .animate-rise { animation: rise 0.4s cubic-bezier(.22,1,.36,1) both; }
        @keyframes blink { 0%,100%{opacity:1}50%{opacity:0} }
        .animate-blink { animation: blink 1s step-end infinite; }
        @keyframes pulse { 0%,100%{opacity:1}50%{opacity:.25} }
        .animate-pulse { animation: pulse 2s ease-in-out infinite; }
        ::selection { background:rgba(0,255,80,0.15); }
        ::-webkit-scrollbar{width:3px}
        ::-webkit-scrollbar-track{background:#000}
        ::-webkit-scrollbar-thumb{background:#0a2a0a;border-radius:2px}
      `}</style>
    </div>
  );
}
