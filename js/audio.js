(function (root) {
  'use strict';

  // Full Web Audio synthesis is added in G2.
  function create() {
    let enabled = true;

    return {
      unlock: function () {},
      setEnabled: function (val) {
        enabled = Boolean(val);
      },
      isEnabled: function () {
        return enabled;
      },
      play: function () {}
    };
  }

  root.SnakeAudio = {
    create: create
  };
}(window));
