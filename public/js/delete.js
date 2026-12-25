function notify(message, status) {
  UIkit.notification({ message, status, pos: 'top-center' });
}

async function deleteFile(file) {
  try {
    const response = await fetch(`/delete/file/${encodeURIComponent(file)}`, { method: 'POST' });
    const result = await response.json();
    if (result.status) {
      notify('File deleted successfully', 'success');
    } else {
      notify(`Error: ${result.reason}`, 'danger');
    }
  } catch (err) {
    console.error(err);
    notify('Error: unable to delete file', 'danger');
  }
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-delete-file]');
  if (button) {
    deleteFile(button.dataset.deleteFile);
  }
});
