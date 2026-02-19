function handler(event) {
  var request = event.request;
  var uri = request.uri;
  if (uri === '/manifesto.md') {
    request.uri = '/MANIFESTO.md';
  } else if (uri.endsWith('/')) {
    request.uri += 'index.html';
  } else if (!uri.includes('.')) {
    request.uri += '/index.html';
  }
  return request;
}
