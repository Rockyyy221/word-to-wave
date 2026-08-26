/*
Word -> Wave
Browser implementation of the Python algorithm.

No server is required. Everything runs locally in the browser.
*/

const SAMPLE_RATE = 44100;
const PER_LETTER = 0.35;
const OVERLAP = 0.5;
const FREQ_LOW = 180.0;
const FREQ_HIGH = 1800.0;

function letterValue(ch) {
    const upper = ch.toUpperCase();
    if (upper >= "A" && upper <= "Z") {
        return upper.charCodeAt(0) - "A".charCodeAt(0) + 1;
    }
    return null;
}

function letterFreq(v) {
    const frac = (v - 1) / 25.0;
    return FREQ_LOW * Math.pow(FREQ_HIGH / FREQ_LOW, frac);
}

function analyzeWord(word) {
    const letters = [...word].filter(ch => letterValue(ch) !== null);
    const n = letters.length;

    let duration = n
        ? Math.max(0.6, PER_LETTER * (1 + (n - 1) * (1 - OVERLAP * 0.5)))
        : 0.6;

    const terms = [];

    letters.forEach((ch, i) => {
        const value = letterValue(ch);
        const frequency = letterFreq(value);
        const phase = (value / 26.0) * 2 * Math.PI;
        const center = (i + 0.5) * PER_LETTER * (1 - OVERLAP * 0.5);
        const width = PER_LETTER * (0.5 + OVERLAP);

        terms.push({
            index: i + 1,
            letter: ch,
            value,
            frequency,
            phase,
            center,
            width
        });
    });

    if (terms.length) {
        const last = terms[terms.length - 1];
        duration = last.center + last.width + 0.15;
    }

    const equationParts = terms.map(term =>
        `a_${term.index}(t)·sin(2π·${term.frequency.toFixed(1)}·t + ${term.phase.toFixed(3)})`
    );

    return {
        input: word,
        letters: letters.join(""),
        terms,
        duration,
        equation: equationParts.length
            ? `f(t) = ${equationParts.join(" + ")}`
            : "f(t) = 0"
    };
}

function hannBump(t, center, width) {
    const x = (t - center) / width;
    if (Math.abs(x) >= 1) return 0;
    return 0.5 * (1 + Math.cos(Math.PI * x));
}

function renderWave(analysis) {
    const sampleCount = Math.floor(SAMPLE_RATE * analysis.duration);
    const signal = new Float32Array(sampleCount);

    for (const term of analysis.terms) {
        for (let i = 0; i < sampleCount; i++) {
            const t = i / SAMPLE_RATE;
            const envelope = hannBump(t, term.center, term.width);

            signal[i] += envelope * Math.sin(
                2 * Math.PI * term.frequency * t + term.phase
            );
        }
    }

    let peak = 0;
    for (let i = 0; i < signal.length; i++) {
        peak = Math.max(peak, Math.abs(signal[i]));
    }

    if (peak > 0) {
        for (let i = 0; i < signal.length; i++) {
            signal[i] /= peak;
        }
    }

    return signal;
}

function floatTo16BitPCM(view, offset, input) {
    for (let i = 0; i < input.length; i++, offset += 2) {
        let sample = Math.max(-1, Math.min(1, input[i]));
        view.setInt16(
            offset,
            sample < 0 ? sample * 0x8000 : sample * 0x7FFF,
            true
        );
    }
}

function writeString(view, offset, text) {
    for (let i = 0; i < text.length; i++) {
        view.setUint8(offset + i, text.charCodeAt(i));
    }
}

function encodeWav(signal, sampleRate = SAMPLE_RATE) {
    const dataSize = signal.length * 2;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    writeString(view, 0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(view, 8, "WAVE");

    writeString(view, 12, "fmt ");
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true);  // PCM format
    view.setUint16(22, 1, true);  // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); // byte rate
    view.setUint16(32, 2, true);               // block align
    view.setUint16(34, 16, true);              // bits/sample

    writeString(view, 36, "data");
    view.setUint32(40, dataSize, true);

    floatTo16BitPCM(view, 44, signal);

    return new Blob([buffer], { type: "audio/wav" });
}

function sanitizeFilename(text) {
    const safe = [...text]
        .filter(ch => /[a-zA-Z0-9]/.test(ch))
        .join("")
        .toLowerCase();

    return `${safe || "word"}.wav`;
}

export {
    analyzeWord,
    renderWave,
    encodeWav,
    sanitizeFilename
};
