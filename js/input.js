(function (root) {
  'use strict';

  const KEY_TO_DIR = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right'
  };

  const SWIPE_THRESHOLD = 24;

  function create(handlers) {
    const onDir = handlers.onDir || function () {};
    const onAction = handlers.onAction || function () {};
    let swipeEl = null;
    let swipeEnabled = true;
    let activePointerId = null;
    let anchorX = 0;
    let anchorY = 0;

    function handleKeyDown(e) {
      const target = e.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      const isTyping = tag === 'input' || tag === 'textarea' || (target && target.isContentEditable);

      if (isTyping) {
        return;
      }

      const code = e.code;

      if (Object.prototype.hasOwnProperty.call(KEY_TO_DIR, code)) {
        e.preventDefault();
        if (e.repeat) {
          return;
        }
        onDir(KEY_TO_DIR[code]);
        return;
      }

      if (code === 'Space') {
        e.preventDefault();
        if (e.repeat) {
          return;
        }
        onAction('space');
        return;
      }

      if (e.repeat) {
        return;
      }

      if (code === 'KeyP') {
        e.preventDefault();
        onAction('pause');
      } else if (code === 'KeyR') {
        e.preventDefault();
        onAction('restart');
      } else if (code === 'Enter') {
        if (tag === 'button') {
          return;
        }
        e.preventDefault();
        onAction('enter');
      } else if (code === 'KeyM') {
        e.preventDefault();
        onAction('mute');
      } else if (code === 'KeyT') {
        e.preventDefault();
        onAction('theme');
      } else if (code === 'KeyV') {
        e.preventDefault();
        onAction('view');
      } else if (code === 'KeyL') {
        e.preventDefault();
        onAction('board');
      } else if (code === 'Escape') {
        e.preventDefault();
        onAction('escape');
      }
    }

    function handlePointerDown(e) {
      if (!swipeEnabled || (e.pointerType === 'mouse' && e.button !== 0)) {
        return;
      }
      activePointerId = e.pointerId;
      anchorX = e.clientX;
      anchorY = e.clientY;
    }

    function handlePointerMove(e) {
      if (!swipeEnabled || activePointerId !== e.pointerId) {
        return;
      }
      const dx = e.clientX - anchorX;
      const dy = e.clientY - anchorY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (absX < SWIPE_THRESHOLD && absY < SWIPE_THRESHOLD) {
        return;
      }

      e.preventDefault();
      if (absX > absY) {
        onDir(dx > 0 ? 'right' : 'left');
      } else {
        onDir(dy > 0 ? 'down' : 'up');
      }
      // Reset drag anchor so a single L-shaped swipe queues two crisp turns.
      anchorX = e.clientX;
      anchorY = e.clientY;
    }

    function handlePointerEnd(e) {
      if (activePointerId === e.pointerId) {
        activePointerId = null;
      }
    }

    function attach(targetSwipeEl) {
      document.addEventListener('keydown', handleKeyDown, { passive: false });
      if (targetSwipeEl) {
        swipeEl = targetSwipeEl;
        swipeEl.addEventListener('pointerdown', handlePointerDown);
        swipeEl.addEventListener('pointermove', handlePointerMove, { passive: false });
        swipeEl.addEventListener('pointerup', handlePointerEnd);
        swipeEl.addEventListener('pointercancel', handlePointerEnd);
        swipeEl.addEventListener('pointerleave', handlePointerEnd);
      }
    }

    function setSwipeEnabled(val) {
      swipeEnabled = Boolean(val);
      if (!swipeEnabled) {
        activePointerId = null;
      }
    }

    function detach() {
      document.removeEventListener('keydown', handleKeyDown);
      if (swipeEl) {
        swipeEl.removeEventListener('pointerdown', handlePointerDown);
        swipeEl.removeEventListener('pointermove', handlePointerMove);
        swipeEl.removeEventListener('pointerup', handlePointerEnd);
        swipeEl.removeEventListener('pointercancel', handlePointerEnd);
        swipeEl.removeEventListener('pointerleave', handlePointerEnd);
        swipeEl = null;
      }
      activePointerId = null;
    }

    return {
      attach: attach,
      detach: detach,
      setSwipeEnabled: setSwipeEnabled
    };
  }

  root.SnakeInput = {
    create: create
  };
}(window));
