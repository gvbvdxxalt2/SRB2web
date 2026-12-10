const PEER_CONFIG = {
    channelConfig: {
        ordered: false,          // Messages can arrive out of order (prevents head-of-line blocking)
        maxRetransmits: 0,       // Never retransmit dropped packets (UDP-like behavior)
        maxPacketLifeTime: null, // Alternative to maxRetransmits: time limit before packet drops (in ms)
        priority: 'high',        // Browser scheduling hint ('very-low', 'low', 'medium', 'high')
        protocol: ''             // Sub-protocol string if required by custom applications
    }
};