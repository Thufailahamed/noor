/* global window */
window.ReactNativeWebView = {
  postMessage(event) {
    if (['ready', 'failed'].includes(event))
      window.parent.postMessage('lulu:' + event, window.location.origin);
  },
};
