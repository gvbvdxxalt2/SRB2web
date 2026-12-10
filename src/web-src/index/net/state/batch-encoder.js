function encodeBatch(messageQueue) {
  let totalLength = 0;
  
  // Calculate total buffer size: 2 bytes for length header + data length per packet
  const buffers = messageQueue.map(item => {
    const buf = item instanceof Uint8Array ? item : new Uint8Array(item);
    totalLength += 2 + buf.byteLength;
    return buf;
  });

  const batchBuffer = new Uint8Array(totalLength);
  const view = new DataView(batchBuffer.buffer);
  let offset = 0;

  for (const buf of buffers) {
    // Write 2-byte unsigned integer length at the current offset
    view.setUint16(offset, buf.byteLength, false); // false = big-endian
    offset += 2;

    // Copy the actual packet data bytes
    batchBuffer.set(buf, offset);
    offset += buf.byteLength;
  }

  return batchBuffer;
}

function decodeBatch(data) {
  let arrayBuffer;
  let byteOffset = 0;
  let byteLength;

  // Normalize whatever SimplePeer hands us into an ArrayBuffer
  if (data instanceof ArrayBuffer) {
    arrayBuffer = data;
    byteLength = data.byteLength;
  } else if (ArrayBuffer.isView(data)) {
    // It's a Uint8Array, DataView, or Buffer view
    arrayBuffer = data.buffer;
    byteOffset = data.byteOffset;
    byteLength = data.byteLength;
  } else {
    // Fallback for array-like objects or Node buffers
    const uint8 = new Uint8Array(data);
    arrayBuffer = uint8.buffer;
    byteOffset = uint8.byteOffset;
    byteLength = uint8.byteLength;
  }

  const view = new DataView(arrayBuffer, byteOffset, byteLength);
  let offset = 0;
  const messages = [];

  // Your existing decoding loop using the safe view
  while (offset < view.byteLength) {
    if (offset + 2 > view.byteLength) break;
    const packetLength = view.getUint16(offset, false);
    offset += 2;

    if (offset + packetLength > view.byteLength) break;
    
    // Extract individual packet chunk as a Uint8Array
    const singlePacket = new Uint8Array(arrayBuffer, byteOffset + offset, packetLength);
    messages.push(singlePacket);
    offset += packetLength;
  }

  return messages;
}

module.exports = { encodeBatch, decodeBatch };