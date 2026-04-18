/* =============================================
   ÉCHOSON — App Logic
   Gemini 1.5 Flash: lyrics + audio search
   ============================================= */

const GEMINI_API_KEY = 'AIzaSyBPdBhB2kJEqj1X0qjkNDHhVOjPbvOu8Pk';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;

// ── State ──
let currentMode = 'lyrics';
let mediaRecorder = null;
let audioChunks = [];
let recordingTimers = {};
let audioBlobs = { sing: null, hum: null };
let audioContexts = { sing: null, hum: null };
let analyserNodes = { sing: null, hum: null };
let animFrames = { sing: null, hum: null };
let isRecording = { sing: false, hum: false };

// ── Service Worker ──
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

// ── Mode Switching ──
function setMode(mode) {
  currentMode = mode;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
  document.querySelector(`[data-mode="${mode}"]`).classList.add('active');
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.getElementById(`mode-${mode}`).classList.add('active');
  clearResults();
}

// ── Lyrics Search ──
async function searchByLyrics() {
  const text = document.getElementById('lyrics-input').value.trim();
  if (!text) {
    showError('Écris quelques paroles dont tu te souviens !');
    return;
  }

  showLoading('Analyse des paroles…');

  const prompt = `Tu es un expert en identification musicale. 
Un utilisateur se souvient de ces paroles (ou fragments de paroles) : "${text}"

Identifie les chansons les plus susceptibles de correspondre. 
Réponds UNIQUEMENT en JSON valide, sans markdown, sans explication. Format exact :
{
  "results": [
    {
      "title": "Titre de la chanson",
      "artist": "Artiste",
      "album": "Album (si connu, sinon null)",
      "year": "Année (si connu, sinon null)",
      "confidence": 90,
      "hint": "Courte phrase expliquant pourquoi ces paroles correspondent"
    }
  ]
}
Donne entre 1 et 6 résultats, triés par probabilité décroissante. Si tu n'es pas sûr, donne quand même les meilleures hypothèses.`;

  try {
    const res = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 1024 }
      })
    });

    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = safeParseJSON(raw);

    if (parsed?.results?.length) {
      showResults(parsed.results);
    } else {
      showError("Aucun résultat trouvé. Essaie d'écrire plus de paroles !");
    }
  } catch (err) {
    showError('Erreur de connexion. Vérifie ta connexion internet.');
  }
}

// ── Audio Recording ──
async function toggleRecord(mode) {
  if (isRecording[mode]) {
    stopRecording(mode);
  } else {
    await startRecording(mode);
  }
}

async function startRecording(mode) {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    isRecording[mode] = true;
    audioChunks = [];

    // Setup visualizer
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const analyser = audioCtx.createAnalyser();
    const source = audioCtx.createMediaStreamSource(stream);
    source.connect(analyser);
    analyser.fftSize = 64;
    audioContexts[mode] = audioCtx;
    analyserNodes[mode] = analyser;
    animateViz(mode);

    // Setup recorder
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = e => { if (e.data.size > 0) audioChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      const blob = new Blob(audioChunks, { type: 'audio/webm' });
      audioBlobs[mode] = blob;
      stream.getTracks().forEach(t => t.stop());
      stopViz(mode);
      document.getElementById(`search-audio-${mode}`).style.display = 'block';
    };
    mediaRecorder.start();

    // UI
    const btn = document.getElementById(`record-btn-${mode}`);
    btn.classList.add('recording');
    btn.querySelector('.record-label').textContent = 'Appuie pour arrêter';

    // Timer
    let secs = 0;
    const timerEl = document.getElementById(`timer-${mode}`);
    recordingTimers[mode] = setInterval(() => {
      secs++;
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      timerEl.textContent = `${m}:${s.toString().padStart(2, '0')}`;
      if (secs >= 30) stopRecording(mode); // max 30s
    }, 1000);

  } catch (err) {
    showError('Impossible d\'accéder au microphone. Autorise l\'accès dans les réglages.');
  }
}

function stopRecording(mode) {
  isRecording[mode] = false;
  if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
  if (recordingTimers[mode]) clearInterval(recordingTimers[mode]);

  const btn = document.getElementById(`record-btn-${mode}`);
  btn.classList.remove('recording');
  btn.querySelector('.record-label').textContent = mode === 'sing' ? 'Appuie pour chanter' : 'Appuie pour fredonner';
}

// ── Visualizer ──
function animateViz(mode) {
  const analyser = analyserNodes[mode];
  if (!analyser) return;
  const bars = document.querySelectorAll(`#viz-bars-${mode} span`);
  const dataArr = new Uint8Array(analyser.frequencyBinCount);

  function draw() {
    animFrames[mode] = requestAnimationFrame(draw);
    analyser.getByteFrequencyData(dataArr);
    bars.forEach((bar, i) => {
      const idx = Math.floor(i * dataArr.length / bars.length);
      const h = Math.max(4, (dataArr[idx] / 255) * 64);
      bar.style.height = h + 'px';
    });
    document.getElementById(`viz-bars-${mode}`).classList.add('active');
  }
  draw();
}

function stopViz(mode) {
  if (animFrames[mode]) cancelAnimationFrame(animFrames[mode]);
  if (audioContexts[mode]) audioContexts[mode].close();
  document.querySelectorAll(`#viz-bars-${mode} span`).forEach(b => { b.style.height = '8px'; });
  document.getElementById(`viz-bars-${mode}`).classList.remove('active');
}

// ── Audio Search (Gemini) ──
async function searchByAudio(mode) {
  const blob = audioBlobs[mode];
  if (!blob) {
    showError('Enregistre d\'abord un extrait audio !');
    return;
  }

  const label = mode === 'sing' ? 'chant' : 'fredonnement';
  showLoading(`Analyse du ${label}…`);

  try {
    const base64 = await blobToBase64(blob);
    const mimeType = blob.type || 'audio/webm';

    const prompt = mode === 'sing'
      ? `Tu es un expert en identification musicale. L'utilisateur a chanté un extrait d'une chanson. Analyse cet audio et identifie les chansons les plus probables. Réponds UNIQUEMENT en JSON valide, sans markdown. Format : {"results":[{"title":"...","artist":"...","album":null,"year":null,"confidence":80,"hint":"..."}]}`
      : `Tu es un expert en identification musicale. L'utilisateur a fredonné l'air d'une chanson (sans paroles). Analyse la mélodie et identifie les chansons qui correspondent le mieux. Réponds UNIQUEMENT en JSON valide, sans markdown. Format : {"results":[{"title":"...","artist":"...","album":null,"year":null,"confidence":80,"hint":"..."}]}`;

    const res = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data: base64 } }
          ]
        }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 1024 }
      })
    });

    const data = await res.json();

    // Check for API errors
    if (data.error) {
      throw new Error(data.error.message || 'API error');
    }

    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = safeParseJSON(raw);

    if (parsed?.results?.length) {
      showResults(parsed.results);
    } else {
      // Fallback: try text description of audio
      await searchByAudioFallback(mode, raw);
    }
  } catch (err) {
    console.error(err);
    showError(`Impossible d'analyser l'audio. Essaie de chanter plus clairement ou utilise le mode Paroles.`);
  }
}

async function searchByAudioFallback(mode, geminiRaw) {
  // If Gemini returned text instead of JSON, try to extract song info from it
  const prompt = `Voici une réponse d'un modèle d'IA qui a tenté d'identifier une chanson à partir d'un ${mode === 'sing' ? 'chant' : 'fredonnement'}: "${geminiRaw}"

Extrait les informations de chanson de cette réponse et retourne UNIQUEMENT du JSON valide: {"results":[{"title":"...","artist":"...","album":null,"year":null,"confidence":70,"hint":"..."}]}
Si aucune chanson n'est mentionnée, retourne {"results":[]}.`;

  const res2 = await fetch(GEMINI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 512 }
    })
  });
  const data2 = await res2.json();
  const raw2 = data2?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsed2 = safeParseJSON(raw2);

  if (parsed2?.results?.length) {
    showResults(parsed2.results);
  } else {
    showError('Essaie de chanter plus fort ou plus longtemps. Tu peux aussi utiliser le mode Paroles !');
  }
}

// ── Helpers ──
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const b64 = reader.result.split(',')[1];
      resolve(b64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function safeParseJSON(text) {
  try {
    // Remove markdown fences
    const clean = text.replace(/```json|```/gi, '').trim();
    // Find first { to last }
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start === -1 || end === -1) return null;
    return JSON.parse(clean.slice(start, end + 1));
  } catch {
    return null;
  }
}

// ── UI Helpers ──
function showLoading(msg) {
  document.getElementById('results').classList.add('hidden');
  const loading = document.getElementById('loading');
  document.getElementById('loading-text').textContent = msg || 'Analyse en cours…';
  loading.classList.remove('hidden');
  loading.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideLoading() {
  document.getElementById('loading').classList.add('hidden');
}

function showResults(results) {
  hideLoading();
  const container = document.getElementById('results');
  const list = document.getElementById('results-list');
  list.innerHTML = '';

  results.forEach((r, i) => {
    const card = document.createElement('div');
    card.className = 'result-card';
    const conf = Math.min(100, Math.max(0, r.confidence || 70));

    let meta = [];
    if (r.album) meta.push(r.album);
    if (r.year) meta.push(r.year);

    card.innerHTML = `
      <div class="result-rank">${i + 1}</div>
      <div class="result-info">
        <div class="result-title">${escHtml(r.title || 'Titre inconnu')}</div>
        <div class="result-artist">${escHtml(r.artist || 'Artiste inconnu')}${meta.length ? ' · ' + escHtml(meta.join(' · ')) : ''}</div>
        ${r.hint ? `<div class="result-extra">${escHtml(r.hint)}</div>` : ''}
      </div>
      <div class="result-confidence">
        <div class="confidence-bar"><div class="confidence-fill" style="width:0%"></div></div>
        <div class="confidence-label">${conf}%</div>
      </div>`;

    list.appendChild(card);

    // Animate bar
    requestAnimationFrame(() => {
      setTimeout(() => {
        card.querySelector('.confidence-fill').style.width = conf + '%';
      }, 100 + i * 80);
    });

    // Click to search YouTube
    card.addEventListener('click', () => {
      const query = encodeURIComponent(`${r.title} ${r.artist}`);
      window.open(`https://www.youtube.com/results?search_query=${query}`, '_blank');
    });
  });

  container.classList.remove('hidden');
  container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function showError(msg) {
  hideLoading();
  const container = document.getElementById('results');
  const list = document.getElementById('results-list');
  list.innerHTML = `<div class="error-card">⚠️ ${escHtml(msg)}</div>`;
  container.classList.remove('hidden');
  container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearResults() {
  document.getElementById('results').classList.add('hidden');
  document.getElementById('results-list').innerHTML = '';
  document.getElementById('loading').classList.add('hidden');
}

function escHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
