/* Dictation YouTube player, speed, video toggle and timeline scrubber */

export function createDictationPlayer({ videoId, getActiveSegment }) {
  let ytPlayer = null;
  let ytReady = false;
  let segmentTimer = null;
  let currentSpeed = 1.0;
  let videoVisible = false;
  let isPlaying = false;

  let tlStart = 0;
  let tlEnd = 0;
  let tlRafId = null;
  let tlDragging = false;

  const btnPauseIcon = document.getElementById('btnPauseIcon');
  const btnPauseLabel = document.getElementById('btnPauseLabel');
  const speedSlider = document.getElementById('speedSlider');
  const speedDisplay = document.getElementById('speedDisplay');
  const speedPresets = document.querySelectorAll('.speed-preset');
  const btnToggleVideo = document.getElementById('btnToggleVideo');
  const playerWrap = document.getElementById('playerWrap');
  const audioPlaceholder = document.getElementById('audioPlaceholder');
  const lblToggle = document.getElementById('lblToggleVideo');

  const timelineWrap = document.getElementById('timelineWrap');
  const timelineTrack = document.getElementById('timelineTrack');
  const timelineFill = document.getElementById('timelineFill');
  const timelineThumb = document.getElementById('timelineThumb');
  const tlCurrentEl = document.getElementById('tlCurrent');
  const tlTotalEl = document.getElementById('tlTotal');

  function setPlaying(val) {
    isPlaying = val;
    const wave = document.getElementById('audioWave');
    if (wave) wave.classList.toggle('playing', val);
    const status = document.getElementById('audioStatus');
    if (status && getActiveSegment()) {
      status.textContent = val ? 'Playing…' : 'Paused';
    }
    if (btnPauseIcon && btnPauseLabel) {
      if (val) {
        btnPauseIcon.innerHTML = '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>';
        btnPauseLabel.textContent = 'Pause';
      } else {
        btnPauseIcon.innerHTML = '<path d="M8 5v14l11-7z"/>';
        btnPauseLabel.textContent = 'Resume';
      }
    }
  }

  function mountYTPlayer() {
    if (ytPlayer || !window.YT?.Player) return;
    ytPlayer = new window.YT.Player('ytPlayer', {
      videoId,
      playerVars: {
        autoplay: 0,
        cc_load_policy: 0,
        iv_load_policy: 3,
        rel: 0,
        modestbranding: 1,
        controls: 1,
      },
      events: {
        onReady: () => { ytReady = true; },
        onStateChange: (e) => {
          if (e.data === window.YT.PlayerState.PLAYING) {
            setPlaying(true);
          } else if (
            e.data === window.YT.PlayerState.PAUSED ||
            e.data === window.YT.PlayerState.ENDED
          ) {
            setPlaying(false);
          }
        },
      },
    });
  }

  window.onYouTubeIframeAPIReady = mountYTPlayer;
  if (window.YT?.Player) mountYTPlayer();

  function startAutoStop(end) {
    clearInterval(segmentTimer);
    segmentTimer = setInterval(() => {
      if (!ytPlayer) return;
      if (ytPlayer.getCurrentTime() >= end) {
        ytPlayer.pauseVideo();
        clearInterval(segmentTimer);
      }
    }, 150);
  }

  function playSegment(start, end) {
    if (!ytReady) return;
    ytPlayer.setPlaybackRate(currentSpeed);
    ytPlayer.seekTo(start, true);
    ytPlayer.playVideo();
    startAutoStop(end);
  }

  function togglePause() {
    const seg = getActiveSegment();
    if (!ytReady || !seg) return;
    if (isPlaying) {
      clearInterval(segmentTimer);
      ytPlayer.pauseVideo();
    } else {
      const cur = ytPlayer.getCurrentTime();
      if (cur >= seg.start_time && cur < seg.end_time) {
        ytPlayer.setPlaybackRate(currentSpeed);
        ytPlayer.playVideo();
        startAutoStop(seg.end_time);
      } else {
        playSegment(seg.start_time, seg.end_time);
      }
    }
  }

  function playOrResume() {
    const seg = getActiveSegment();
    if (!seg) return;
    if (!isPlaying && ytReady) {
      const cur = ytPlayer.getCurrentTime();
      if (cur > seg.start_time && cur < seg.end_time) {
        togglePause();
        return;
      }
    }
    playSegment(seg.start_time, seg.end_time);
  }

  function setSpeed(val) {
    currentSpeed = parseFloat(val);
    if (speedSlider) speedSlider.value = currentSpeed;
    if (speedDisplay) {
      speedDisplay.textContent = currentSpeed % 1 === 0
        ? `${currentSpeed}×`
        : `${currentSpeed.toFixed(2).replace(/0+$/, '')}×`;
    }
    speedPresets.forEach((btn) => {
      btn.classList.toggle('active', parseFloat(btn.dataset.speed) === currentSpeed);
    });
    if (ytReady && ytPlayer) {
      try { ytPlayer.setPlaybackRate(currentSpeed); } catch { /* ignore */ }
    }
  }

  function setVideoVisible(visible) {
    videoVisible = visible;
    playerWrap?.classList.toggle('hidden', !visible);
    audioPlaceholder?.classList.toggle('hidden', visible);
    btnToggleVideo?.classList.toggle('active', visible);
    if (lblToggle) lblToggle.textContent = visible ? 'Hide video' : 'Show video';
  }

  function setTimelinePos(ratio) {
    const pct = Math.min(Math.max(ratio * 100, 0), 100);
    if (timelineFill) timelineFill.style.width = `${pct}%`;
    if (timelineThumb) timelineThumb.style.left = `${pct}%`;
  }

  function tickTimeline() {
    if (ytReady && ytPlayer && !tlDragging) {
      const cur = ytPlayer.getCurrentTime();
      const pos = Math.min(Math.max(cur - tlStart, 0), tlEnd - tlStart);
      setTimelinePos(pos / (tlEnd - tlStart));
      if (tlCurrentEl) tlCurrentEl.textContent = `${pos.toFixed(1)}s`;
    }
    tlRafId = requestAnimationFrame(tickTimeline);
  }

  function initTimeline(start, end) {
    tlStart = start;
    tlEnd = end;
    if (tlTotalEl) tlTotalEl.textContent = `${(end - start).toFixed(1)}s`;
    if (tlCurrentEl) tlCurrentEl.textContent = '0.0s';
    setTimelinePos(0);
    timelineWrap?.classList.remove('hidden');
    cancelAnimationFrame(tlRafId);
    tlRafId = requestAnimationFrame(tickTimeline);
  }

  function seekFromEvent(e) {
    const rect = timelineTrack.getBoundingClientRect();
    const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    const target = tlStart + ratio * (tlEnd - tlStart);
    if (ytReady) {
      ytPlayer.seekTo(target, true);
      startAutoStop(tlEnd);
      setTimelinePos(ratio);
      if (tlCurrentEl) tlCurrentEl.textContent = `${(ratio * (tlEnd - tlStart)).toFixed(1)}s`;
    }
  }

  if (speedSlider) speedSlider.addEventListener('input', () => setSpeed(speedSlider.value));
  speedPresets.forEach((btn) => btn.addEventListener('click', () => setSpeed(btn.dataset.speed)));
  btnToggleVideo?.addEventListener('click', () => setVideoVisible(!videoVisible));

  if (timelineTrack) {
    timelineTrack.addEventListener('mousedown', (e) => {
      tlDragging = true;
      timelineTrack.classList.add('dragging');
      seekFromEvent(e);

      const onMove = (ev) => { if (tlDragging) seekFromEvent(ev); };
      const onUp = () => {
        tlDragging = false;
        timelineTrack.classList.remove('dragging');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    timelineTrack.addEventListener('touchstart', (e) => {
      tlDragging = true;
      timelineTrack.classList.add('dragging');
      seekFromEvent(e.touches[0]);

      const onMove = (ev) => { if (tlDragging) seekFromEvent(ev.touches[0]); };
      const onEnd = () => {
        tlDragging = false;
        timelineTrack.classList.remove('dragging');
        timelineTrack.removeEventListener('touchmove', onMove);
        timelineTrack.removeEventListener('touchend', onEnd);
      };
      timelineTrack.addEventListener('touchmove', onMove, { passive: true });
      timelineTrack.addEventListener('touchend', onEnd);
    }, { passive: true });
  }

  return {
    isReady: () => ytReady,
    playSegment,
    playOrResume,
    togglePause,
    setSpeed,
    setVideoVisible,
    initTimeline,
  };
}
