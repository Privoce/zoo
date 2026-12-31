// Old AI replies linked to the guide or the redirected viewer. Only the
// browser sees the fragment. Leave its encoding and validation to the viewer.
{
  const openPreview = () => {
    if (!location.hash.startsWith('#design=') || location.protocol === 'file:') return
    location.replace('/preview.html' + location.hash)
  }
  window.addEventListener('hashchange', openPreview)
  openPreview()
}
