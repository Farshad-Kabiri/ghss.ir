fetch('/api/profile').then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
  if (data && data.role === 'resident' && !/profile\.html$/.test(location.pathname) && !/change-password\.html$/.test(location.pathname) && !/chat\.html$/.test(location.pathname)) {
    location.replace('/profile.html');
  }
});
