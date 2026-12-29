import { useEffect, useRef, useState } from "react";
import { Agentation } from "agentation";

const TEMPO_MS = 380;
const MELODY = [
  [261.63, 0.75], [261.63, 0.25], [293.66, 1], [261.63, 1], [349.23, 1], [329.63, 2],
  [261.63, 0.75], [261.63, 0.25], [293.66, 1], [261.63, 1], [392.0, 1], [349.23, 2],
  [261.63, 0.75], [261.63, 0.25], [523.25, 1], [440.0, 1], [349.23, 1], [329.63, 1], [293.66, 2],
  [466.16, 0.75], [466.16, 0.25], [440.0, 1], [349.23, 1], [392.0, 1], [349.23, 2.5],
];

const ENVELOPE_FRAME_COUNT = 30;
const ENVELOPE_FRAME_MS = 38;
const ENVELOPE_FRAMES = Array.from(
  { length: ENVELOPE_FRAME_COUNT },
  (_, i) => `/envelope-frames/frame_${String(i).padStart(3, "0")}.png`
);

const BALLOON_COLORS = [
  "#c43e38",
  "#e0a43b",
  "#d97c84",
  "#7a9a65",
  "#d86843",
  "#f3e6d3",
];

function BirthdayWishApp() {
  const [stage, setStage] = useState("envelope"); // "envelope" | "card" | "letter" | "cake"
  const [envelopePhase, setEnvelopePhase] = useState("idle"); // "idle" | "opening" | "exiting"
  const [openFrame, setOpenFrame] = useState(0);
  const [balloons, setBalloons] = useState([]);
  const [poppedCount, setPoppedCount] = useState(0);
  const balloonIdRef = useRef(0);

  // Audio state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [usingMp3, setUsingMp3] = useState(false);

  const mp3AudioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const masterGainRef = useRef(null);
  const synthTimerRef = useRef(null);
  const frameTimerRef = useRef(null);
  const noteIndexRef = useRef(0);
  const isPlayingRef = useRef(false);
  const usingMp3Ref = useRef(false);
  const isMutedRef = useRef(false);

  // Preload all 30 envelope opening frames for smooth playback
  useEffect(() => {
    ENVELOPE_FRAMES.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  useEffect(() => {
    return () => {
      clearTimeout(synthTimerRef.current);
      clearTimeout(frameTimerRef.current);
      if (mp3AudioRef.current) {
        mp3AudioRef.current.pause();
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  function ensureAudioContext() {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const gain = ctx.createGain();
      gain.gain.value = isMutedRef.current ? 0 : 0.26;
      gain.connect(ctx.destination);
      audioCtxRef.current = ctx;
      masterGainRef.current = gain;
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume();
    }
  }

  function playWarmNote(freq, durationSec) {
    const ctx = audioCtxRef.current;
    const masterGain = masterGainRef.current;
    if (!ctx || !masterGain) return;

    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const noteGain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 2, now);

    overtoneGain.gain.setValueAtTime(0.18, now);

    noteGain.gain.setValueAtTime(0.001, now);
    noteGain.gain.exponentialRampToValueAtTime(0.85, now + 0.03);
    noteGain.gain.exponentialRampToValueAtTime(
      0.001,
      now + Math.max(0.12, durationSec * 0.92)
    );

    osc1.connect(noteGain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(noteGain);
    noteGain.connect(masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationSec);
    osc2.stop(now + durationSec);
  }

  function scheduleNextSynthNote() {
    if (!isPlayingRef.current || usingMp3Ref.current) return;
    const [freq, beats] = MELODY[noteIndexRef.current];
    const durMs = beats * TEMPO_MS;

    playWarmNote(freq, durMs / 1000);
    noteIndexRef.current = (noteIndexRef.current + 1) % MELODY.length;

    synthTimerRef.current = setTimeout(scheduleNextSynthNote, durMs);
  }

  function startSynth() {
    usingMp3Ref.current = false;
    setUsingMp3(false);
    ensureAudioContext();
    clearTimeout(synthTimerRef.current);
    isPlayingRef.current = true;
    setIsPlaying(true);
    scheduleNextSynthNote();
  }

  function startBirthdayMusic() {
    if (isPlayingRef.current) return;

    if (!mp3AudioRef.current) {
      const audio = new Audio("/birthday-song.mp3");
      audio.loop = true;
      mp3AudioRef.current = audio;
    }

    mp3AudioRef.current.muted = isMutedRef.current;
    mp3AudioRef.current
      .play()
      .then(() => {
        usingMp3Ref.current = true;
        setUsingMp3(true);
        isPlayingRef.current = true;
        setIsPlaying(true);
      })
      .catch(() => {
        startSynth();
      });
  }

  function pauseBirthdayMusic() {
    isPlayingRef.current = false;
    setIsPlaying(false);
    clearTimeout(synthTimerRef.current);
    if (mp3AudioRef.current && usingMp3Ref.current) {
      mp3AudioRef.current.pause();
    }
  }

  function stopBirthdayMusic() {
    pauseBirthdayMusic();
    noteIndexRef.current = 0;
    if (mp3AudioRef.current) {
      mp3AudioRef.current.currentTime = 0;
    }
  }

  function handleOpenEnvelope() {
    if (envelopePhase !== "idle" || stage !== "envelope") return;
    setEnvelopePhase("opening");
    setOpenFrame(0);

    let current = 0;
    function stepFrame() {
      current += 1;
      if (current < ENVELOPE_FRAME_COUNT) {
        setOpenFrame(current);
        // Sync card fade-in right as the envelope opens wide
        if (current === 21) {
          setEnvelopePhase("exiting");
          setStage("card");
        }
        frameTimerRef.current = setTimeout(stepFrame, ENVELOPE_FRAME_MS);
      } else {
        frameTimerRef.current = setTimeout(() => {
          setEnvelopePhase("idle");
          setOpenFrame(0);
        }, 500);
      }
    }

    frameTimerRef.current = setTimeout(stepFrame, ENVELOPE_FRAME_MS);
  }

  function handleNextToLetter() {
    setStage("letter");
  }

  function handleNextToCake() {
    setStage("cake");
    startBirthdayMusic();
  }

  // Spawn rising balloons while on the cake stage
  useEffect(() => {
    if (stage !== "cake") {
      setBalloons([]);
      return;
    }

    function spawnBalloon() {
      const id = ++balloonIdRef.current;
      const newBalloon = {
        id,
        left: 8 + Math.random() * 82,
        size: 46 + Math.random() * 20,
        duration: 6.5 + Math.random() * 3.5,
        sway: (Math.random() - 0.5) * 34,
        color: BALLOON_COLORS[Math.floor(Math.random() * BALLOON_COLORS.length)],
        popped: false,
      };
      setBalloons((prev) => [...prev.slice(-14), newBalloon]);
    }

    for (let i = 0; i < 4; i++) {
      setTimeout(spawnBalloon, i * 260);
    }
    const interval = setInterval(spawnBalloon, 950);

    return () => clearInterval(interval);
  }, [stage]);

  function playPopSound() {
    if (isMutedRef.current) return;
    try {
      ensureAudioContext();
      const ctx = audioCtxRef.current;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } catch {
      // Ignore audio errors if context isn't ready
    }
  }

  function handlePopBalloon(id) {
    setBalloons((prev) =>
      prev.map((b) => (b.id === id && !b.popped ? { ...b, popped: true } : b))
    );
    setPoppedCount((c) => c + 1);
    playPopSound();

    setTimeout(() => {
      setBalloons((prev) => prev.filter((b) => b.id !== id));
    }, 360);
  }

  function handleReplay() {
    clearTimeout(frameTimerRef.current);
    stopBirthdayMusic();
    setPoppedCount(0);
    setBalloons([]);
    setEnvelopePhase("idle");
    setOpenFrame(0);
    setStage("envelope");
  }

  function handleTogglePlayPause() {
    if (isPlayingRef.current) {
      pauseBirthdayMusic();
    } else if (usingMp3Ref.current && mp3AudioRef.current) {
      mp3AudioRef.current
        .play()
        .then(() => {
          isPlayingRef.current = true;
          setIsPlaying(true);
        })
        .catch(startSynth);
    } else {
      startBirthdayMusic();
    }
  }

  function handleToggleMute() {
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);

    if (mp3AudioRef.current) {
      mp3AudioRef.current.muted = nextMuted;
    }
    if (masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(
        nextMuted ? 0 : 0.26,
        audioCtxRef.current.currentTime,
        0.03
      );
    }
  }

  let musicStatusText = "Music paused";
  if (isPlaying) {
    musicStatusText = isMuted
      ? "Muted"
      : usingMp3
        ? "Playing birthday-song.mp3"
        : "Playing Happy Birthday";
  }

  return (
    <>
      <div className="bg-stage" aria-hidden="true" />

      <main className="app-shell">
        <div
          className={`dim-overlay ${stage === "cake" ? "is-visible" : ""}`}
          aria-hidden="true"
        />
        {/* STATE 1: Levitating Envelope */}
        <section
          className={`stage-panel envelope-stage ${
            stage === "envelope" ? "is-active" : ""
          } ${envelopePhase === "opening" ? "is-opening" : ""} ${
            envelopePhase === "exiting" ? "is-exiting" : ""
          }`}
          aria-label="Birthday envelope"
          aria-hidden={stage !== "envelope"}
        >
          <button
            className="envelope-btn"
            type="button"
            onClick={handleOpenEnvelope}
            aria-label="Tap to open your birthday letter"
          >
            <div className="envelope-wrap">
              <img
                src={ENVELOPE_FRAMES[openFrame]}
                alt="Closed cream envelope sealed with a red heart"
                className="envelope-img"
              />
            </div>
            <div className="envelope-shadow" aria-hidden="true" />
            <span className="tap-cue">
              <span className="heart-dot" aria-hidden="true">
                &hearts;
              </span>
              Tap to open
            </span>
          </button>
        </section>

        {/* STATE 2: Wishing Card */}
        <section
          className={`stage-panel card-stage ${stage === "card" ? "is-active" : ""}`}
          aria-label="Birthday wishing card"
          aria-hidden={stage !== "card"}
        >
          <div className="card-floating-layout">
            <div className="collage-card-canvas">
              <img
                src="/Gemini_Generated_Image (6).png"
                alt="Vintage Polaroid and handwritten birthday letter collage"
                className="collage-card-img"
              />
              <div className="collage-text-layer">
                <div className="collage-title-overlay">Happy Birthday</div>
                <div className="collage-body-overlay">
                  <p className="collage-lead">
                    Happiest Birthday Swaappss!!(Saarrpp) ❤️🥹🫂
                  </p>
                  <p>
                    Nuvvu na life lo undadam honestly chala special. Mana silly
                    fights, endless talks, random jokes, teasing and crazy
                    memories anni eppatiki special eh. Sometimes words lo
                    cheppalekapoyina, you really mean a lot to me. ❤️
                  </p>
                  <p>
                    Life lo nuvvu anukunnavi anni jaragali, nee dreams anni
                    fulfil avvali. Eppudu happy ga undali, face meedha smile
                    alane undali. Enni ups and downs vachina, never lose
                    yourself. You deserve all the happiness in this world.
                  </p>
                  <p>
                    Manam entha busy ayina, entha distance unna, mana bond
                    matram eppatiki ilane undali. Fights, arguments enni
                    vachina, friendship matram change avvakudadhu. 😂❤️
                  </p>
                  <p>
                    Always remember, nee happiness lo celebrate cheyadaniki, bad
                    times lo support ga undadaniki nenu eppudu unta.
                  </p>
                  <p>
                    Once again, happiest birthday! More memories, more craziness
                    and many more birthdays together. Love you loads ra! 🫶🏻🧿
                  </p>
                </div>
                <div className="collage-signoff-overlay">
                  With all my love ♡
                </div>
              </div>
            </div>

            <div className="card-actions-row">
              <button
                className="scrapbook-btn"
                type="button"
                onClick={handleNextToLetter}
              >
                Next{" "}
                <span className="btn-accent" aria-hidden="true">
                  &hearts;
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* STATE 3: Handwritten Birthday Wishes on Vintage Paper */}
        <section
          className={`stage-panel letter-stage ${stage === "letter" ? "is-active" : ""}`}
          aria-label="Birthday wishes letter"
          aria-hidden={stage !== "letter"}
        >
          <div className="letter-floating-layout">
            <div className="wishes-paper-stack">
              <div className="wishes-paper-back" aria-hidden="true" />
              <div className="wishes-paper-wrap">
                <div className="wishes-paper-content">
                  <h2 className="wishes-heading">Happy Birthday, Bestie!</h2>
                  <p className="wishes-body">
                    May this new year of your life bring you endless laughter, soft
                    and sunny mornings, and every dream your heart has been quietly
                    wishing for. Thank you for every memory, every late-night talk,
                    and for simply being you. You deserve all the happiness in the
                    world today and always.
                  </p>
                  <p className="wishes-signoff">Always rooting for you &hearts;</p>
                </div>
              </div>
            </div>

            <div className="card-actions-row">
              <button
                className="scrapbook-btn"
                type="button"
                onClick={handleNextToCake}
              >
                Next{" "}
                <span className="btn-accent" aria-hidden="true">
                  &hearts;
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Rising Balloons Layer (outside transformed stage so fixed positioning spans full viewport) */}
        {stage === "cake" && (
          <div className="balloons-layer" aria-hidden="false">
            {balloons.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`balloon-item ${b.popped ? "is-popped" : ""}`}
                style={{
                  left: `${b.left}%`,
                  width: `${b.size}px`,
                  height: `${Math.round(b.size * 1.22)}px`,
                  "--balloon-color": b.color,
                  "--rise-dur": `${b.duration}s`,
                  "--sway-x": `${b.sway}px`,
                }}
                onClick={() => !b.popped && handlePopBalloon(b.id)}
                aria-label="Pop birthday balloon"
              >
                <span className="balloon-body" />
                <span className="balloon-string" aria-hidden="true" />
                {b.popped && (
                  <span className="balloon-pop-text" aria-hidden="true">
                    +1!
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* STATE 4: Dimmed Cake Reveal, Balloon Pop Game & Birthday Song */}
        <section
          className={`stage-panel cake-stage ${stage === "cake" ? "is-active" : ""}`}
          aria-label="Birthday cake celebration"
          aria-hidden={stage !== "cake"}
        >
          <div className="cake-header-row">
            <h1 className="cake-heading">Make a Wish!</h1>
            <div className="balloon-counter" aria-live="polite">
              🎈 Popped: <strong>{poppedCount}</strong>
            </div>
          </div>

          <div className="cake-pedestal">
            <div className="candle-aura" aria-hidden="true" />
            <div className="cake-frame">
              <img
                src="/cake-cutout.png"
                alt="Painted birthday cake with five lit candles and a red bow"
                className="cake-img"
              />
              <div className="flames-layer" aria-hidden="true">
                <span className="flame-glow" />
                <span className="flame-glow" />
                <span className="flame-glow" />
                <span className="flame-glow" />
                <span className="flame-glow" />
              </div>
            </div>
          </div>

          <div className="cake-controls">
            <button className="pill-btn" type="button" onClick={handleReplay}>
              Replay
            </button>
          </div>

          <div className="music-bar" role="region" aria-label="Birthday music controls">
            <button
              className="music-icon-btn"
              type="button"
              onClick={handleTogglePlayPause}
            >
              {isPlaying ? "Pause" : "Play"}
            </button>
            <button
              className="music-icon-btn"
              type="button"
              onClick={handleToggleMute}
            >
              {isMuted ? "Unmute" : "Mute"}
            </button>
            <span className="music-status">{musicStatusText}</span>
          </div>
        </section>
      </main>
    </>
  );
}

function App() {
  return (
    <>
      <BirthdayWishApp />
      {process.env.NODE_ENV === "development" && <Agentation />}
    </>
  );
}

export default App;
