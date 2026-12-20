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

  function create(handlers) {
    const onDir = handlers.onDir || function () {};
    const onAction = handlers.onAction || function () {};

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
      } else if (code === 'Escape') {
        e.preventDefault();
        onAction('escape');
      }
    }

    function attach() {
      document.addEventListener('keydown', handleKeyDown, { passive: false });
    }

    function detach() {
      document.removeEventListener('keydown', handleKeyDown);
    }

    return {
      attach: attach,
      detach: detach
    };
  }

  root.SnakeInput = {
    create: create
  };
}(window));
