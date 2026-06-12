// Control panel: picks the two input devices, captures PCM16 @ 24kHz via an
// AudioWorklet, streams it to the server, and mirrors session status.

const STORAGE_KEY = "live-translator.devices";

const cards = Object.fromEntries(
  [...document.querySelectorAll("[data-channel]")].map((el) => [
    el.dataset.channel,
    {
      el,
      select: el.querySelector('[data-role="device"]'),
      pill: el.querySelector('[data-role="pill"]'),
      meter: el.querySelector('[data-role="meter"]'),
      partial: el.querySelector('[data-role="partial"]'),
    },
  ]),
);

const toggleBtn = document.getElementById("toggle");
const feed = document.getElementById("feed");

const overlayUrl = `${location.origin}/overlay`;
document.getElementById("overlay-url").textContent = overlayUrl;
document.getElementById("demo-link").href = "/overlay?demo=1&bg=1";
document.getElementById("preview").src = "/overlay?bg=1&scale=0.85";
document.getElementById("copy-url").onclick = () =>
  navigator.clipboard.writeText(overlayUrl);

let session = null; // { audioContext, perChannel: Map }

// ---------------------------------------------------------------------------
// Devices

async function refreshDevices() {
  let devices = await navigator.mediaDevices.enumerateDevices();
  if (!devices.some((d) => d.kind === "audioinput" && d.label)) {
    // Labels are hidden until the page has mic permission.
    const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
    probe.getTracks().forEach((t) => t.stop());
    devices = await navigator.mediaDevices.enumerateDevices();
  }
  const inputs = devices.filter((d) => d.kind === "audioinput");
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");

  for (const [channel, card] of Object.entries(cards)) {
    card.select.replaceChildren(
      ...inputs.map((d) => new Option(d.label || d.deviceId, d.deviceId)),
    );
    const fallback =
      channel === "inbound"
        ? inputs.find((d) => /blackhole|loopback/i.test(d.label))?.deviceId
        : inputs.find((d) => d.deviceId === "default")?.deviceId;
    card.select.value = saved[channel] ?? fallback ?? inputs[0]?.deviceId ?? "";
    card.select.onchange = saveDevices;
  }
  toggleBtn.disabled = inputs.length === 0;
}

function saveDevices() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(
      Object.fromEntries(
        Object.entries(cards).map(([ch, card]) => [ch, card.select.value]),
      ),
    ),
  );
}

// ---------------------------------------------------------------------------
// Session

async function startSession() {
  const audioContext = new AudioContext({ sampleRate: 24000 });
  const perChannel = new Map();
  try {
    await audioContext.audioWorklet.addModule("/pcm-worklet.js");

    for (const [channel, card] of Object.entries(cards)) {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: card.select.value },
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: channel === "outbound",
        },
      });

      const ws = new WebSocket(`ws://${location.host}/ws/audio?channel=${channel}`);
      ws.binaryType = "arraybuffer";

      const source = audioContext.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(audioContext, "pcm16-capture");
      source.connect(worklet);
      // A node chain that never reaches the destination may not be pulled by
      // the audio graph — route through a muted gain so capture always runs.
      const mute = audioContext.createGain();
      mute.gain.value = 0;
      worklet.connect(mute);
      mute.connect(audioContext.destination);

      let level = 0;
      worklet.port.onmessage = ({ data }) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(data.pcm);
        level = Math.max(data.rms * 3, level * 0.8);
        card.meter.style.transform = `scaleX(${Math.min(1, level)})`;
      };

      perChannel.set(channel, { stream, ws, worklet, source });
    }
  } catch (err) {
    // If a later channel fails to open, tear down whatever already started so
    // we never leave a live mic or a billed server pipeline running.
    teardownChannels(perChannel);
    await audioContext.close();
    throw err;
  }

  session = { audioContext, perChannel };
  toggleBtn.textContent = "Stop session";
  toggleBtn.dataset.running = "true";
}

function teardownChannels(perChannel) {
  for (const { stream, ws, worklet, source } of perChannel.values()) {
    worklet.port.onmessage = null;
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    ws.close();
  }
}

function stopSession() {
  if (!session) return;
  teardownChannels(session.perChannel);
  session.audioContext.close();
  session = null;
  for (const card of Object.values(cards)) {
    card.meter.style.transform = "scaleX(0)";
    card.partial.innerHTML = "&nbsp;";
  }
  toggleBtn.textContent = "Start session";
  toggleBtn.dataset.running = "false";
}

toggleBtn.onclick = () => {
  if (session) {
    stopSession();
  } else {
    toggleBtn.disabled = true;
    startSession()
      .catch((err) => alert(`Could not start: ${err.message}`))
      .finally(() => (toggleBtn.disabled = false));
  }
};

// ---------------------------------------------------------------------------
// Status + caption feed

function connectCaptions() {
  const ws = new WebSocket(`ws://${location.host}/ws/captions`);
  ws.onmessage = (msg) => {
    let event;
    try {
      event = JSON.parse(msg.data);
    } catch {
      return;
    }
    const card = cards[event.channel];
    if (!card) return;

    if (event.type === "status") {
      card.pill.textContent = event.state;
      card.pill.dataset.state = event.state;
      card.pill.title = event.message ?? "";
      if (event.partial) card.partial.textContent = event.partial;
      if (event.state === "listening") card.partial.innerHTML = "&nbsp;";
    }

    if (event.type === "caption") {
      card.partial.innerHTML = "&nbsp;";
      addFeedItem(event);
    }
  };
  ws.onclose = () => setTimeout(connectCaptions, 2000);
}

function addFeedItem(event) {
  feed.querySelector(".feed-empty")?.remove();
  const li = document.createElement("li");
  li.dataset.channel = event.channel;
  const who = event.channel === "outbound" ? "You · EN → JA" : "Them · JA → EN";
  li.innerHTML = `
    <div class="who"></div>
    <div class="big"></div>
    <div class="small"></div>`;
  li.querySelector(".who").textContent = who;
  li.querySelector(".big").textContent = event.translated;
  li.querySelector(".small").textContent = event.original;
  feed.prepend(li);
  while (feed.children.length > 50) feed.lastChild.remove();
}

refreshDevices().catch((err) => alert(`Audio devices unavailable: ${err.message}`));
navigator.mediaDevices.addEventListener?.("devicechange", () =>
  refreshDevices().catch(() => {}),
);
connectCaptions();
