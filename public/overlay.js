// Overlay renderer — listens for finalized caption events and paints the
// two blocks. Only finalized phrases are shown; partials never render here.

const params = new URLSearchParams(location.search);
if (params.get("bg")) document.body.classList.add("show-bg");
if (params.get("scale")) {
  document.documentElement.style.setProperty("--font-scale", params.get("scale"));
}

const blocks = {
  bottom: {
    el: document.getElementById("block-bottom"),
    primary: document.getElementById("bottom-primary"),
    secondary: document.getElementById("bottom-secondary"),
    timer: 0,
  },
  top: {
    el: document.getElementById("block-top"),
    primary: document.getElementById("top-primary"),
    secondary: document.getElementById("top-secondary"),
    timer: 0,
  },
};

// Hold time scales with how much there is to read.
function readingMs(text) {
  return Math.min(9000, Math.max(2800, 1200 + 70 * text.length));
}

function showCaption({ block, original, translated }) {
  const b = blocks[block];
  if (!b) return;
  b.primary.textContent = translated;
  b.secondary.textContent = original;

  // Restart the entry animation even when replacing a visible caption.
  b.el.classList.remove("is-visible");
  void b.el.offsetWidth;
  b.el.classList.add("is-visible");

  clearTimeout(b.timer);
  b.timer = setTimeout(() => {
    b.el.classList.remove("is-visible");
  }, readingMs(translated + original));
}

function connect() {
  const ws = new WebSocket(`ws://${location.host}/ws/captions`);
  ws.onmessage = (msg) => {
    let event;
    try {
      event = JSON.parse(msg.data);
    } catch {
      return;
    }
    if (event.type === "caption") showCaption(event);
  };
  ws.onclose = () => setTimeout(connect, 2000);
}

// ---------------------------------------------------------------------------
// Demo mode (?demo=1) — scripted exchange for styling and OBS positioning,
// no server events needed.

const DEMO_SCRIPT = [
  {
    block: "bottom",
    original: "Hey! Thanks for making time today.",
    translated: "やあ！今日は時間を作ってくれてありがとう。",
  },
  {
    block: "top",
    original: "こちらこそ。デザインの進捗、楽しみにしていました。",
    translated: "Likewise. I've been looking forward to seeing the design progress.",
  },
  {
    block: "bottom",
    original: "We just finished the new landing page concepts.",
    translated: "新しいランディングページのコンセプトが完成したところです。",
  },
  {
    block: "top",
    original: "素晴らしい。配色はブランドガイドに沿っていますか？",
    translated: "Wonderful. Does the color palette follow the brand guide?",
  },
];

function runDemo() {
  let i = 0;
  showCaption(DEMO_SCRIPT[i]);
  setInterval(() => {
    i = (i + 1) % DEMO_SCRIPT.length;
    showCaption(DEMO_SCRIPT[i]);
  }, 4200);
}

if (params.get("demo")) {
  runDemo();
} else {
  connect();
}
