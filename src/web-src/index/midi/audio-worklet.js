class RingBuffer {
    constructor(capacity, numChannels) {
        this.capacity = capacity;
        // Pre-allocate typed arrays once to avoid garbage collection
        this.channels = Array.from({ length: numChannels }, () => new Float32Array(capacity));
        this.writeIndex = 0;
        this.readIndex = 0;
        this.size = 0;
    }

    write(incomingChannels) {
        const numChannels = incomingChannels.length;
        const length = incomingChannels[0].length;

        if (this.size + length > this.capacity) {
            return; // Overflow protection
        }

        for (let c = 0; c < numChannels; c++) {
            const src = incomingChannels[c];
            const dest = this.channels[c];
            let writePos = this.writeIndex;

            for (let i = 0; i < length; i++) {
                dest[writePos] = src[i];
                writePos = (writePos + 1) % this.capacity;
            }
        }

        this.writeIndex = (this.writeIndex + length) % this.capacity;
        this.size += length;
    }

    read(outputChannels) {
        const numChannels = outputChannels.length;
        const length = outputChannels[0].length;

        if (this.size < length) {
            // Buffer underrun: output silence to prevent popping
            for (let c = 0; c < numChannels; c++) {
                outputChannels[c].fill(0);
            }
            return false;
        }

        for (let c = 0; c < numChannels; c++) {
            const dest = outputChannels[c];
            const src = this.channels[c];
            let readPos = this.readIndex;

            for (let i = 0; i < length; i++) {
                dest[i] = src[readPos];
                readPos = (readPos + 1) % this.capacity;
            }
        }

        this.readIndex = (this.readIndex + length) % this.capacity;
        this.size -= length;
        return true;
    }
}

class SpessasynthPassthroughProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        // Allocate a ring buffer holding ~0.5 seconds of stereo audio (22050 samples at 44.1kHz)
        this.ringBuffer = new RingBuffer(8192, 2);
        this.targetChunkSize = 512; // Request chunks of this size

        this.port.onmessage = (event) => {
            const eventBuffers = event.data.channels || event.data;
            if (!eventBuffers) {
                return;
            }
            // Fast write into pre-allocated memory without .push() or .slice()
            this.ringBuffer.write(eventBuffers);
        };
    }

    process(inputs, outputs, parameters) {
        const output = outputs[0];
        
        // Drain a steady 128-sample block out of the ring buffer
        const hasData = this.ringBuffer.read(output);

        // If our buffer is getting low, request more data from the main thread/worker
        if (this.ringBuffer.size < this.targetChunkSize) {
            this.port.postMessage({
                channelSize: this.targetChunkSize,
            });
        }

        return true;
    }
}

registerProcessor("spessasynth-processor", SpessasynthPassthroughProcessor);