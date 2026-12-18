class RingBuffer {
  constructor(size) {
    this.size = Math.ceil(size) + 1;
    this.queue = new Float32Array(this.size);

    // Index for Write Delay Sample
    this.rear = 0;
  }

  write(data) {
    this.queue[this.rear++] = data;

    if (this.rear >= this.size) {
      this.rear %= this.size;
    }
  }

  read(delaySamples) {
    const clampedSamples = Math.min(Math.max(0.0, delaySamples), this.size - 2);

    let front = this.rear - 1 - clampedSamples;

    if (front < 0) {
      front += this.size;
    }

    // Linear Interpolation
    const index1 = Math.floor(front) % this.size;
    const index0 = Math.floor(front - 1 + this.size) % this.size;

    const delta = front - Math.floor(front);

    return this.queue[index0] * (1.0 - delta) + this.queue[index1] * delta;
  }

  reset() {
    this.queue.fill(0.0);
    this.rear = 0;
  }
}

class DelayNodeProcessor extends AudioWorkletProcessor {
  static MAX_DELAY_TIME = 5;

  static get parameterDescriptors() {
    return [
      {
        name: 'delayTime',
        defaultValue: 0.0,
        minValue: 0.0,
        maxValue: DelayNodeProcessor.MAX_DELAY_TIME,
        automationRate: 'a-rate'
      }
    ];
  }

  constructor() {
    super();

    this.ringbuffers = [new RingBuffer(DelayNodeProcessor.MAX_DELAY_TIME * sampleRate), new RingBuffer(DelayNodeProcessor.MAX_DELAY_TIME * sampleRate)];

    this.port.onmessage = (event) => {
      if (typeof event.data.reset === 'boolean' && event.data.reset) {
        this.ringbuffers.forEach((ringbuffer) => {
          ringbuffer.reset();
        });
      }
    };
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];

    if (!input || input.length === 0) {
      return true;
    }

    const numberOfChannels = Math.min(input.length, this.ringbuffers.length);

    const delayTimeParam = parameters.delayTime;

    for (let channelNumber = 0; channelNumber < numberOfChannels; channelNumber++) {
      const bufferSize = input[channelNumber].length;
      const ringbuffer = this.ringbuffers[channelNumber];

      for (let n = 0; n < bufferSize; n++) {
        const currentDelayTime = delayTimeParam.length > 1 ? delayTimeParam[n] : delayTimeParam[0];

        ringbuffer.write(input[channelNumber][n]);

        output[channelNumber][n] = ringbuffer.read(currentDelayTime * sampleRate);
      }
    }

    return true;
  }
}

registerProcessor('DelayNodeProcessor', DelayNodeProcessor);
