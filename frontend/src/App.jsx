import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play, Square, Volume2, VolumeX, ThumbsUp, Zap, Gavel,
  MessageSquare, RotateCcw, Trophy, Swords, Sparkles,
} from "lucide-react";

const WS = "ws://localhost:8000/ws";
const API = "http://localhost:8000";
const M = {
  "llama3.1": { n: "Llama 3.1", p: "8B", c: "Meta" },
  "llama3.1:latest": { n: "Llama 3.1", p: "8B", c: "Meta" },
  "gemma2:2b": { n: "Gemma 2", p: "2B", c: "Google" },
  "phi3:mini": { n: "Phi-3 Mini", p: "3.8B", c: "Microsoft" },
};
const gm = (id) => M[id] || { n: id, p: "?", c: "?" };

const T = {
  bg: "#07070f", card: "#0c0c1a", raised: "#111125", surface: "#181838",
  border: "#1a1a38", borderHi: "#2a2a55", text: "#ededfa", soft: "#b0b0d0",
  dim: "#5c5c80", accent: "#8b5cf6", cyan: "#06b6d4", pink: "#ec4899",
  orange: "#f97316", green: "#22c55e",
};

/* ── Animated Waveform ── */
function Wave({ on, color }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 2.5, height: 26 }}>
      {[14, 20, 11, 18, 13, 16, 10].map((h, i) => (
        <motion.div key={i}
          animate={on ? { height: [4, h, 4] } : { height: 4 }}
          transition={on ? { duration: 0.35 + i * 0.06, repeat: Infinity, ease: "easeInOut" } : { duration: 0.3 }}
          style={{ width: 3, minHeight: 4, borderRadius: 2, backgroundColor: color }}
        />
      ))}
    </div>
  );
}

/* ── Thinking Dots ── */
function Dots({ color }) {
  return (
    <div style={{ display: "flex", gap: 5 }}>
      {[0, 1, 2].map((i) => (
        <motion.div key={i}
          animate={{ opacity: [0.15, 1, 0.15], scale: [0.7, 1.2, 0.7] }}
          transition={{ duration: 1.3, repeat: Infinity, delay: i * 0.18 }}
          style={{ width: 7, height: 7, borderRadius: "50%", backgroundColor: color }}
        />
      ))}
    </div>
  );
}

/* ── Small Badge ── */
function Badge({ children, color }) {
  return (
    <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 6, background: color + "14", color, fontFamily: "'JetBrains Mono', monospace", fontWeight: 600 }}>
      {children}
    </span>
  );
}

/* ── Status Pill ── */
function StatusPill({ icon, label, color }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }}
      style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 14px", borderRadius: 10, background: color + "10", border: `1px solid ${color}18` }}>
      {icon}
      <span style={{ fontSize: 11, fontWeight: 600, color }}>{label}</span>
    </motion.div>
  );
}

/* ── Round Transition Overlay ── */
function RoundTransition({ message }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.5 }}
      style={{
        position: "absolute", inset: 0, display: "flex", alignItems: "center",
        justifyContent: "center", zIndex: 20, borderRadius: 22,
        background: "rgba(7,7,15,0.92)", backdropFilter: "blur(12px)",
      }}
    >
      <motion.div
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        style={{
          display: "flex", flexDirection: "column", alignItems: "center", gap: 16,
        }}
      >
        <motion.div
          animate={{ rotate: [0, 360] }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          style={{
            width: 48, height: 48, borderRadius: 14,
            border: `2px solid ${T.accent}`,
            borderTopColor: "transparent",
          }}
        />
        <span style={{
          fontSize: 20, fontWeight: 800, color: T.accent,
          fontFamily: "'Syne', sans-serif", letterSpacing: "-0.01em",
          textAlign: "center",
        }}>
          {message}
        </span>
        <div style={{
          width: 80, height: 3, borderRadius: 3,
          background: `linear-gradient(90deg, transparent, ${T.accent}, transparent)`,
        }} />
      </motion.div>
    </motion.div>
  );
}

/* ── Debater Panel ── */
function Panel({ side, model, text, active, speaking, round, votes, onVote, transition }) {
  const m = gm(model);
  const isA = side === "a";
  const col = isA ? T.cyan : T.pink;
  const tag = isA ? "FOR" : "AGAINST";
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [text]);

  return (
    <motion.div initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: isA ? 0.05 : 0.15 }}
      style={{
        display: "flex", flexDirection: "column", borderRadius: 22, overflow: "hidden",
        position: "relative",
        border: `1px solid ${active ? col + "50" : col + "1a"}`,
        background: `linear-gradient(${isA ? 172 : 188}deg, ${col}06 0%, ${T.card} 28%)`,
        transition: "border-color 0.6s, box-shadow 0.6s",
        boxShadow: active ? `0 0 70px ${col}0c, 0 0 25px ${col}06` : `0 2px 20px ${col}04`,
      }}>
      {/* Accent line */}
      <div style={{ position: "absolute", top: 0, left: "8%", right: "8%", height: 2, background: `linear-gradient(90deg, transparent, ${col}, transparent)`, opacity: active ? 1 : 0.35, transition: "opacity 0.6s" }} />

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 26px", borderBottom: `1px solid ${col}0e` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <motion.div animate={active ? { scale: [1, 1.08, 1] } : {}} transition={{ duration: 1.6, repeat: Infinity }}
            style={{ width: 48, height: 48, borderRadius: 15, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17, fontWeight: 800, color: col, background: col + "10", border: `1px solid ${col}25` }}>
            {isA ? "A" : "B"}
          </motion.div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}>
              <span style={{ fontWeight: 700, fontSize: 17, color: col }}>{m.n}</span>
              <Badge color={col}>{m.p}</Badge>
            </div>
            <span style={{ fontSize: 12, color: T.dim }}>{m.c} · Arguing <span style={{ color: col, fontWeight: 600 }}>{tag}</span></span>
          </div>
        </div>
        <AnimatePresence mode="wait">
          {speaking && <StatusPill key="s" icon={<Wave on color={col} />} label="Speaking" color={col} />}
          {active && !speaking && <StatusPill key="t" icon={<Dots color={col} />} label="Thinking" color={col} />}
        </AnimatePresence>
      </div>

      {/* Content */}
      <div ref={ref} style={{
        flex: 1, padding: "22px 26px", overflowY: "auto", minHeight: 260, position: "relative",
        backgroundImage: "linear-gradient(rgba(255,255,255,0.008) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.008) 1px, transparent 1px)",
        backgroundSize: "32px 32px",
      }}>
        {/* Round transition overlay */}
        <AnimatePresence>
          {transition && <RoundTransition message={transition} />}
        </AnimatePresence>

        {text ? (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ fontSize: 15, lineHeight: 1.9, color: T.soft, margin: 0 }}>
            {text}
            {active && <motion.span animate={{ opacity: [1, 0, 1] }} transition={{ duration: 0.75, repeat: Infinity }} style={{ color: T.accent, marginLeft: 3 }}>|</motion.span>}
          </motion.p>
        ) : (
          <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, opacity: 0.3 }}>
            <div style={{ width: 60, height: 60, borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center", border: `1.5px dashed ${col}28` }}>
              <MessageSquare size={26} style={{ color: col }} />
            </div>
            <span style={{ fontSize: 13, color: T.dim }}>Waiting to speak...</span>
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 26px", borderTop: `1px solid ${col}0a` }}>
        <motion.button onClick={onVote} whileHover={{ scale: 1.07 }} whileTap={{ scale: 0.93 }}
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 18px", borderRadius: 12, fontSize: 12, fontWeight: 700, background: col + "0e", color: col, border: `1px solid ${col}1e`, cursor: "pointer", outline: "none", fontFamily: "'Space Grotesk', sans-serif" }}>
          <ThumbsUp size={14} /> {votes || 0} votes
        </motion.button>
        {round > 0 && (
          <div style={{ display: "flex", gap: 7 }}>
            {[1, 2, 3].map((r) => (
              <div key={r} style={{ width: 9, height: 9, borderRadius: "50%", background: r <= round ? col : col + "20", boxShadow: r === round ? `0 0 10px ${col}` : "none", transition: "all 0.5s" }} />
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}

/* ── Judge Panel ── */
function Judge({ verdict, judging, model }) {
  const m = gm(model);
  const col = T.orange;
  return (
    <motion.div initial={{ opacity: 0, y: 35 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65 }}
      style={{ borderRadius: 22, overflow: "hidden", position: "relative", border: `1px solid ${col}25`, background: `linear-gradient(180deg, ${col}06 0%, ${T.card} 35%)` }}>
      <div style={{ position: "absolute", top: 0, left: "8%", right: "8%", height: 2, background: `linear-gradient(90deg, transparent, ${col}, transparent)`, opacity: 0.7 }} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 28px", borderBottom: `1px solid ${col}0e` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <motion.div animate={judging ? { rotate: [0, -5, 5, 0] } : {}} transition={{ duration: 2, repeat: Infinity }}
            style={{ width: 48, height: 48, borderRadius: 15, display: "flex", alignItems: "center", justifyContent: "center", background: col + "10", border: `1px solid ${col}22` }}>
            <Gavel size={23} style={{ color: col }} />
          </motion.div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}>
              <span style={{ fontWeight: 700, fontSize: 17, color: col }}>Judge's Verdict</span>
              <Badge color={col}>{m.p}</Badge>
            </div>
            <span style={{ fontSize: 12, color: T.dim }}>{m.n} · {m.c}</span>
          </div>
        </div>
        {judging && <StatusPill icon={<Wave on color={col} />} label="Deliberating..." color={col} />}
      </div>
      <div style={{ padding: "24px 30px", minHeight: 100 }}>
        {verdict ? (
          <p style={{ fontSize: 15, lineHeight: 1.9, color: T.soft, margin: 0 }}>
            {verdict}
            {judging && <motion.span animate={{ opacity: [1, 0, 1] }} transition={{ duration: 0.75, repeat: Infinity }} style={{ color: T.accent, marginLeft: 3 }}>|</motion.span>}
          </p>
        ) : (
          <div style={{ textAlign: "center", color: T.dim, fontSize: 14, padding: "24px 0" }}>
            The judge will deliver the verdict after all rounds...
          </div>
        )}
      </div>
    </motion.div>
  );
}

/* ── Vote Poll Bar ── */
function Poll({ a, b }) {
  const t = a + b;
  const pA = t > 0 ? (a / t) * 100 : 50;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 6, fontWeight: 700 }}>
        <span style={{ color: T.cyan }}>{Math.round(pA)}%</span>
        <span style={{ color: T.dim, fontSize: 9 }}>{t} vote{t !== 1 ? "s" : ""}</span>
        <span style={{ color: T.pink }}>{Math.round(100 - pA)}%</span>
      </div>
      <div style={{ height: 7, borderRadius: 7, background: T.raised, display: "flex", overflow: "hidden", border: `1px solid ${T.border}` }}>
        <div style={{ width: `${pA}%`, background: `linear-gradient(90deg, ${T.cyan}, #0e8fa0)`, borderRadius: "7px 0 0 7px", transition: "width 1s" }} />
        <div style={{ width: `${100 - pA}%`, background: `linear-gradient(90deg, #c0306a, ${T.pink})`, borderRadius: "0 7px 7px 0", transition: "width 1s" }} />
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════ */
/* MAIN APP                                                */
/* ════════════════════════════════════════════════════════ */

export default function App() {
  const [topic, setTopic] = useState("");
  const [debateId, setDebateId] = useState(null);
  const [status, setStatus] = useState("idle");
  const [round, setRound] = useState(0);
  const [roundName, setRoundName] = useState("");
  const [speaker, setSpeaker] = useState(null);
  const [tA, setTA] = useState("");
  const [tB, setTB] = useState("");
  const [verdict, setVerdict] = useState("");
  const [votes, setVotes] = useState({ debater_a: 0, debater_b: 0 });
  const [topics, setTopics] = useState([]);
  const [conn, setConn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [spk, setSpk] = useState(null);
  const [focused, setFocused] = useState(false);
  const [transition, setTransition] = useState(null);
  const ws = useRef(null);
  const audio = useRef(null);
  const mutedRef = useRef(muted);
  const models = { a: "llama3.1", b: "gemma2:2b", j: "phi3:mini" };

  useEffect(() => { mutedRef.current = muted; }, [muted]);

  const play = useCallback((u) => {
    if (mutedRef.current) return;
    if (audio.current) audio.current.pause();
    const a = new Audio(u);
    audio.current = a;
    a.play().catch(() => {});
  }, []);

  useEffect(() => {
    fetch(`${API}/topics`).then((r) => r.json()).then((d) => setTopics(d.topics || [])).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    let reconnectTimer = null;

    const go = () => {
      if (cancelled) return;
      const s = new WebSocket(WS);
      s.onopen = () => { if (!cancelled) setConn(true); };
      s.onclose = () => {
        if (cancelled) return;
        setConn(false);
        reconnectTimer = setTimeout(go, 2000);
      };
      s.onmessage = (e) => {
        if (cancelled) return;
        const d = JSON.parse(e.data);

        switch (d.type) {
          case "round_transition":
            setTransition(d.message);
            setTA("");
            setTB("");
            setSpeaker(null);
            setSpk(null);
            break;

          case "round_start":
            setTransition(null);
            setRound(d.round);
            setRoundName(d.round_name);
            setSpeaker(d.speaker);
            setStatus("running");
            if (d.speaker === "debater_a") setTA("");
            if (d.speaker === "debater_b") setTB("");
            break;

          case "audio_ready":
            play(`${API}${d.audio_url}`);
            setSpk(d.speaker);
            break;

          case "text_chunk":
            if (d.speaker === "debater_a") setTA((p) => p + d.chunk);
            else if (d.speaker === "debater_b") setTB((p) => p + d.chunk);
            break;

          case "turn_complete":
            if (d.full_text) {
              if (d.speaker === "debater_a") setTA(d.full_text);
              else if (d.speaker === "debater_b") setTB(d.full_text);
            }
            setSpeaker(null);
            setTimeout(() => setSpk(null), 2000);
            break;

          case "round_complete":
            setSpeaker(null);
            setSpk(null);
            break;

          case "judging_start":
            setTransition(null);
            setStatus("judging");
            setSpeaker("judge");
            break;

          case "judge_chunk":
            setVerdict((p) => p + d.chunk);
            break;

          case "debate_complete":
            setStatus("complete");
            setSpeaker(null);
            setSpk(null);
            setTransition(null);
            if (d.verdict) setVerdict(d.verdict);
            if (d.votes) setVotes(d.votes);
            break;

          case "vote_update":
            setVotes(d.votes);
            break;
        }
      };
      ws.current = s;
    };
    go();
    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws.current) ws.current.close();
    };
  }, [play]);

  const start = async () => {
    if (!topic.trim()) return;
    setTA(""); setTB(""); setVerdict(""); setVotes({ debater_a: 0, debater_b: 0 });
    setRound(0); setStatus("running"); setTransition(null);
    try {
      const r = await fetch(`${API}/debate/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topic.trim(), model_a: models.a, model_b: models.b, model_judge: models.j }),
      });
      setDebateId((await r.json()).debate_id);
    } catch {
      setStatus("idle");
    }
  };

  const vote = (s) => {
    if (!debateId || !ws.current) return;
    ws.current.send(JSON.stringify({ type: "vote", debate_id: debateId, vote_for: s }));
  };

  const reset = () => {
    setStatus("idle"); setTopic(""); setTA(""); setTB(""); setVerdict("");
    setVotes({ debater_a: 0, debater_b: 0 }); setDebateId(null); setRound(0);
    setSpeaker(null); setSpk(null); setTransition(null);
    if (audio.current) audio.current.pause();
  };

  const live = status === "running" || status === "judging";

  return (
    <div style={{ minHeight: "100vh", background: T.bg, color: T.text, fontFamily: "'Space Grotesk', sans-serif" }}>
      {/* Ambient background */}
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 0, background: "radial-gradient(ellipse at 12% 8%, rgba(6,182,212,0.055) 0%, transparent 55%), radial-gradient(ellipse at 88% 8%, rgba(236,72,153,0.055) 0%, transparent 55%), radial-gradient(ellipse at 50% 95%, rgba(139,92,246,0.035) 0%, transparent 55%)" }} />

      <div style={{ position: "relative", zIndex: 1, maxWidth: 1480, margin: "0 auto", padding: "clamp(20px, 3vw, 52px) clamp(20px, 4vw, 64px)", display: "flex", flexDirection: "column", minHeight: "100vh" }}>

        {/* ═══ HEADER ═══ */}
        <motion.header initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }}
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ width: 54, height: 54, borderRadius: 18, background: "linear-gradient(135deg, #8b5cf6, #6d28d9)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 8px 32px rgba(139,92,246,0.3)" }}>
              <Swords size={25} color="white" />
            </div>
            <div>
              <h1 style={{ fontSize: 30, fontWeight: 900, margin: 0, letterSpacing: "-0.025em", fontFamily: "'Syne', sans-serif", lineHeight: 1.1 }}>
                <span style={{ background: "linear-gradient(135deg, #a78bfa, #7c3aed)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Debatrix</span>
              </h1>
              <p style={{ fontSize: 13, color: T.dim, margin: "4px 0 0" }}>
                <span style={{ color: T.cyan }}>Meta</span> vs <span style={{ color: T.pink }}>Google</span> · Judged by <span style={{ color: T.orange }}>Microsoft</span> · 100% Local AI
              </p>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <AnimatePresence>
              {live && (
                <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }}
                  style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 18px", borderRadius: 16, background: T.card, border: `1px solid ${T.border}` }}>
                  <Zap size={14} style={{ color: T.accent }} />
                  <span style={{ fontSize: 12, color: T.dim }}>Round</span>
                  <div style={{ display: "flex", gap: 5 }}>
                    {[1, 2, 3].map((r) => (
                      <div key={r} style={{ width: 28, height: 28, borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, background: r === round ? T.accent : r < round ? T.accent + "22" : T.raised, color: r <= round ? "#fff" : T.dim, boxShadow: r === round ? `0 0 14px ${T.accent}55` : "none", transition: "all 0.4s" }}>{r}</div>
                    ))}
                  </div>
                  {roundName && <span style={{ fontSize: 11, color: T.dim, marginLeft: 2 }}>· {roundName}</span>}
                </motion.div>
              )}
            </AnimatePresence>
            <button onClick={() => setMuted((m) => !m)}
              style={{ width: 44, height: 44, borderRadius: 14, background: T.card, border: `1px solid ${T.border}`, color: T.dim, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <motion.div
              animate={conn ? { boxShadow: ["0 0 0 0px rgba(34,197,94,0.5)", "0 0 0 7px rgba(34,197,94,0)", "0 0 0 0px rgba(34,197,94,0.5)"] } : {}}
              transition={{ duration: 2.5, repeat: Infinity }}
              style={{ width: 13, height: 13, borderRadius: "50%", background: conn ? T.green : "#ef4444" }}
              title={conn ? "Connected" : "Disconnected"}
            />
          </div>
        </motion.header>

        {/* ═══ TOPIC INPUT ═══ */}
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} style={{ marginTop: 40 }}>
          <div style={{ display: "flex", gap: 14, alignItems: "stretch" }}>
            <input
              type="text" value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !live && start()}
              onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
              placeholder="Type any debate topic... e.g. 'AI will replace most jobs by 2030'"
              disabled={live}
              style={{
                flex: 1, padding: "20px 28px", borderRadius: 20, fontSize: 16,
                background: T.card, border: `1.5px solid ${focused ? T.accent + "70" : T.border}`,
                color: T.text, outline: "none",
                boxShadow: focused ? `0 0 0 4px ${T.accent}18` : "none",
                transition: "all 0.35s", opacity: live ? 0.35 : 1,
                fontFamily: "'Space Grotesk', sans-serif",
              }}
            />
            {status === "idle" || status === "complete" ? (
              <motion.button
                onClick={status === "complete" ? reset : start}
                disabled={!topic.trim() && status !== "complete"}
                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}
                style={{
                  padding: "20px 40px", borderRadius: 20,
                  background: `linear-gradient(135deg, ${T.accent}, #7c3aed)`,
                  color: "white", fontWeight: 700, fontSize: 16, border: "none",
                  cursor: "pointer", display: "flex", alignItems: "center", gap: 10,
                  opacity: !topic.trim() && status !== "complete" ? 0.3 : 1,
                  whiteSpace: "nowrap", fontFamily: "'Space Grotesk', sans-serif",
                  boxShadow: `0 6px 25px ${T.accent}28`,
                }}>
                {status === "complete" ? <><RotateCcw size={18} /> New Debate</> : <><Play size={18} /> Start Debate</>}
              </motion.button>
            ) : (
              <motion.button onClick={reset} whileTap={{ scale: 0.96 }}
                style={{
                  padding: "20px 40px", borderRadius: 20,
                  background: "rgba(239,68,68,0.06)", color: "#f87171",
                  border: "1.5px solid rgba(239,68,68,0.18)", fontWeight: 700,
                  fontSize: 16, cursor: "pointer", display: "flex", alignItems: "center",
                  gap: 10, whiteSpace: "nowrap", fontFamily: "'Space Grotesk', sans-serif",
                }}>
                <Square size={18} /> Stop
              </motion.button>
            )}
          </div>
          <AnimatePresence>
            {status === "idle" && topics.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 20, alignItems: "center" }}>
                <span style={{ fontSize: 12, color: T.dim, display: "flex", alignItems: "center", gap: 5 }}>
                  <Sparkles size={13} style={{ opacity: 0.45 }} /> Hot topics:
                </span>
                {topics.slice(0, 6).map((t, i) => (
                  <motion.button key={i} onClick={() => setTopic(t)}
                    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                    whileHover={{ y: -3, borderColor: T.accent, boxShadow: `0 6px 20px ${T.accent}12` }}
                    style={{ padding: "9px 18px", borderRadius: 14, fontSize: 12, fontWeight: 500, background: T.raised, color: T.dim, border: `1px solid ${T.border}`, cursor: "pointer", fontFamily: "'Space Grotesk', sans-serif" }}>
                    {t}
                  </motion.button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        {/* ═══ DEBATE PANELS ═══ */}
        <div style={{ flex: 1, display: "grid", gridTemplateColumns: "1fr 72px 1fr", gap: 22, marginTop: 32, minHeight: "54vh" }}>
          <Panel side="a" model={models.a} text={tA} active={speaker === "debater_a"} speaking={spk === "debater_a"} round={round} votes={votes.debater_a} onVote={() => vote("debater_a")} transition={transition} />
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 28 }}>
            <motion.div animate={live ? { rotate: [0, 3, -3, 0] } : {}} transition={{ duration: 5, repeat: Infinity }}
              style={{ width: 64, height: 64, borderRadius: 20, background: T.raised, border: `1px solid ${T.borderHi}`, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `0 0 25px ${T.accent}18` }}>
              <span style={{ fontSize: 22, fontWeight: 900, color: T.accent, fontFamily: "'Syne', sans-serif" }}>VS</span>
            </motion.div>
            <AnimatePresence>
              {(live || status === "complete") && (
                <motion.div initial={{ opacity: 0, scale: 0.75 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} style={{ width: 85 }}>
                  <Poll a={votes.debater_a} b={votes.debater_b} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <Panel side="b" model={models.b} text={tB} active={speaker === "debater_b"} speaking={spk === "debater_b"} round={round} votes={votes.debater_b} onVote={() => vote("debater_b")} transition={transition} />
        </div>

        {/* ═══ JUDGE ═══ */}
        <AnimatePresence>
          {(status === "judging" || status === "complete") && (
            <motion.div style={{ marginTop: 28 }}>
              <Judge verdict={verdict} judging={status === "judging"} model={models.j} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══ COMPLETE BADGE ═══ */}
        <AnimatePresence>
          {status === "complete" && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.4 }}
              style={{ textAlign: "center", marginTop: 28 }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "16px 32px", borderRadius: 20, background: T.accent + "0a", border: `1px solid ${T.accent}22` }}>
                <Trophy size={21} style={{ color: T.accent }} />
                <span style={{ fontSize: 15, fontWeight: 700, color: T.accent }}>Debate Complete</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══ FOOTER ═══ */}
        <div style={{ textAlign: "center", fontSize: 12, color: T.dim, marginTop: 48, paddingTop: 20, paddingBottom: 12, borderTop: `1px solid ${T.border}` }}>
          Built for <span style={{ color: T.orange, fontWeight: 600 }}>NVIDIA GTC 2026</span> · Powered by <span style={{ color: T.accent, fontWeight: 600 }}>Ollama</span> · <span style={{ color: T.cyan }}>Llama 3.1</span> · <span style={{ color: T.pink }}>Gemma 2</span> · <span style={{ color: T.orange }}>Phi-3</span> · Kokoro TTS
        </div>
      </div>
    </div>
  );
}