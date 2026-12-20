/*
 * SnakeOnline: the world leaderboard client (talks to /api/scores).
 * Only works when the page is served over http(s) by a host that has the API
 * (the live site). Opened from a file, or on a host without the API, it reports
 * itself unavailable and the UI hides the world board.
 */
(function (root) {
  'use strict';

  const URL_PATH = '/api/scores';
  let availability = null;

  function served() {
    return typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && typeof fetch === 'function';
  }

  function getJson(res) {
    return res.json().catch(function () { return {}; }).then(function (body) {
      if (!res.ok) {
        const err = new Error(body.error || ('HTTP ' + res.status));
        err.status = res.status;
        throw err;
      }
      return body;
    });
  }

  /** Resolves true when the world board can be used. Checked once per page load. */
  function available() {
    if (!served()) return Promise.resolve(false);
    if (!availability) {
      availability = fetch(URL_PATH + '?mode=classic', { headers: { Accept: 'application/json' } })
        .then(function (res) { return res.ok; })
        .catch(function () { return false; });
    }
    return availability;
  }

  /** Top entries: [{ rank, initials, score, apples, level, speed, date }]. */
  function top(mode, date) {
    let q = '?mode=' + encodeURIComponent(mode);
    if (date) q += '&date=' + encodeURIComponent(date);
    return fetch(URL_PATH + q, { headers: { Accept: 'application/json' } })
      .then(getJson)
      .then(function (body) { return body.entries || []; });
  }

  /** Post a finished run. Resolves { score, rank }; rejects with a readable message. */
  function submit(initials, summary) {
    return fetch(URL_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ initials: initials, score: summary.score, run: summary.run })
    }).then(getJson);
  }

  const SnakeOnline = {
    WORLD_MODES: ['classic', 'wrap', 'cube', 'daily'],
    available: available,
    top: top,
    submit: submit
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SnakeOnline;
  } else {
    root.SnakeOnline = SnakeOnline;
  }
}(this));
