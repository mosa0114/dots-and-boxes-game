import type { VoiceSignalPayload } from './firebaseRoom';

const VOICE_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:openrelay.metered.ca:80' },
  {
    urls: [
      'turn:openrelay.metered.ca:80',
      'turn:openrelay.metered.ca:443',
      'turns:openrelay.metered.ca:443',
    ],
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

export interface VoiceStateSnapshot {
  joined: boolean;
  micMuted: boolean;
  speakerMuted: boolean;
  connectedPeers: string[];
  error: string | null;
}

export class VoiceChatManager {
  private myId: string;
  private sendSignal: (to: string, signal: Record<string, unknown>) => void;
  private setVoiceActive: (active: boolean) => void;
  private onStateChange: (snapshot: VoiceStateSnapshot) => void;

  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioEls = new Map<string, HTMLAudioElement>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();

  private joined = false;
  private micMuted = false;
  private speakerMuted = false;
  private error: string | null = null;

  constructor(opts: {
    myId: string;
    sendSignal: (to: string, signal: Record<string, unknown>) => void;
    setVoiceActive: (active: boolean) => void;
    onStateChange: (snapshot: VoiceStateSnapshot) => void;
  }) {
    this.myId = opts.myId;
    this.sendSignal = opts.sendSignal;
    this.setVoiceActive = opts.setVoiceActive;
    this.onStateChange = opts.onStateChange;
  }

  private emitState() {
    const connectedPeers: string[] = [];
    for (const [id, pc] of this.peers.entries()) {
      if (
        pc.connectionState === 'connected' ||
        pc.iceConnectionState === 'connected' ||
        pc.iceConnectionState === 'completed'
      ) {
        connectedPeers.push(id);
      }
    }
    this.onStateChange({
      joined: this.joined,
      micMuted: this.micMuted,
      speakerMuted: this.speakerMuted,
      connectedPeers,
      error: this.error,
    });
  }

  async join(activeVoicePeerIds: string[]): Promise<boolean> {
    if (this.joined) return true;
    this.error = null;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.error = 'MIC_UNSUPPORTED';
      this.emitState();
      return false;
    }

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.joined = true;
      this.micMuted = false;
      this.setVoiceActive(true);
      this.emitState();
      this.syncPeers(activeVoicePeerIds);
      return true;
    } catch {
      this.error = 'MIC_DENIED';
      this.emitState();
      return false;
    }
  }

  leave() {
    this.joined = false;
    this.micMuted = false;
    this.error = null;
    this.setVoiceActive(false);

    for (const pc of this.peers.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    this.peers.clear();
    this.pendingIce.clear();

    for (const el of this.audioEls.values()) {
      try {
        el.pause();
        el.srcObject = null;
        el.remove();
      } catch {
        // ignore
      }
    }
    this.audioEls.clear();

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }

    this.emitState();
  }

  toggleMicMute() {
    if (!this.localStream) return;
    this.micMuted = !this.micMuted;
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = !this.micMuted;
    }
    this.emitState();
  }

  toggleSpeakerMute() {
    this.speakerMuted = !this.speakerMuted;
    for (const el of this.audioEls.values()) {
      el.muted = this.speakerMuted;
    }
    this.emitState();
  }

  syncPeers(activeVoicePeerIds: string[]) {
    if (!this.joined || !this.localStream) return;
    const activeSet = new Set(activeVoicePeerIds.filter((id) => id !== this.myId));

    // Close peers who left voice chat
    for (const [peerId, pc] of this.peers.entries()) {
      if (!activeSet.has(peerId)) {
        try {
          pc.close();
        } catch {
          // ignore
        }
        this.peers.delete(peerId);
        const el = this.audioEls.get(peerId);
        if (el) {
          el.pause();
          el.srcObject = null;
          el.remove();
          this.audioEls.delete(peerId);
        }
      }
    }

    // Connect to peers where our ID is lexicographically smaller (prevents SDP glare!)
    for (const peerId of activeSet) {
      if (!this.peers.has(peerId) && this.myId < peerId) {
        this.initiateOffer(peerId).catch(() => {});
      }
    }

    this.emitState();
  }

  private createPeerConnection(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) {
      try {
        existing.close();
      } catch {
        // ignore
      }
    }

    const pc = new RTCPeerConnection({ iceServers: VOICE_ICE_SERVERS });
    this.peers.set(peerId, pc);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(peerId, {
          kind: 'ice',
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0] || new MediaStream([ev.track]);
      let audioEl = this.audioEls.get(peerId);
      if (!audioEl) {
        audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        audioEl.setAttribute('playsinline', 'true');
        audioEl.style.display = 'none';
        document.body.appendChild(audioEl);
        this.audioEls.set(peerId, audioEl);
      }
      audioEl.muted = this.speakerMuted;
      audioEl.srcObject = stream;
      audioEl.play().catch(() => {});
    };

    pc.onconnectionstatechange = () => this.emitState();
    pc.oniceconnectionstatechange = () => this.emitState();

    return pc;
  }

  private async initiateOffer(peerId: string) {
    const pc = this.createPeerConnection(peerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.sendSignal(peerId, { kind: 'offer', sdp: offer.sdp, type: offer.type });
  }

  async handleSignal(payload: VoiceSignalPayload) {
    if (!this.joined || !this.localStream || payload.from === this.myId) return;
    const sig = payload.signal as {
      kind?: string;
      sdp?: string;
      type?: RTCSdpType;
      candidate?: RTCIceCandidateInit;
    };

    try {
      if (sig.kind === 'offer' && sig.sdp) {
        const pc = this.createPeerConnection(payload.from);
        await pc.setRemoteDescription({ type: 'offer', sdp: sig.sdp });
        await this.flushPendingIce(payload.from, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendSignal(payload.from, { kind: 'answer', sdp: answer.sdp, type: answer.type });
      } else if (sig.kind === 'answer' && sig.sdp) {
        const pc = this.peers.get(payload.from);
        if (pc && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription({ type: 'answer', sdp: sig.sdp });
          await this.flushPendingIce(payload.from, pc);
        }
      } else if (sig.kind === 'ice' && sig.candidate) {
        const pc = this.peers.get(payload.from);
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(sig.candidate);
        } else {
          const list = this.pendingIce.get(payload.from) ?? [];
          list.push(sig.candidate);
          this.pendingIce.set(payload.from, list);
        }
      }
    } catch {
      // ignore transient ICE/SDP races
    }
  }

  private async flushPendingIce(peerId: string, pc: RTCPeerConnection) {
    const queued = this.pendingIce.get(peerId);
    if (!queued || queued.length === 0) return;
    this.pendingIce.delete(peerId);
    for (const c of queued) {
      try {
        await pc.addIceCandidate(c);
      } catch {
        // ignore
      }
    }
  }
}
