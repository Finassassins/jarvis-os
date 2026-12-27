// Passes the microphone on in tenths of a second.
registerProcessor('mic', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1600); this.i = 0; }
  process(inputs) { const x = inputs[0] && inputs[0][0]; if (x) for (const v of x) { this.b[this.i++] = v; if (this.i === 1600) { this.port.postMessage(this.b); this.b = new Float32Array(1600); this.i = 0; } } return true; }
});
