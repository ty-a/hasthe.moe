/* Based on https://getuikit.com/docs/upload */
const bar = document.getElementById('js-progressbar');
const statusBox = document.getElementById('status');
const imageLink = document.getElementById('image-link');
const errorText = document.getElementById('error-p');

function showProgress(event) {
  bar.hidden = false;
  bar.max = event.total;
  bar.value = event.loaded;
}

function showLink(link) {
  statusBox.className = 'uk-alert-success';
  imageLink.href = link;
  imageLink.hidden = false;
  errorText.hidden = true;
}

function showError(reason) {
  statusBox.className = 'uk-alert-danger';
  errorText.textContent = reason;
  errorText.hidden = false;
  imageLink.hidden = true;
}

UIkit.upload('.js-upload', {
  url: '/upload',
  name: 'file',
  multiple: true,
  mime: 'image/*',

  loadStart: showProgress,
  progress: showProgress,
  loadEnd: showProgress,

  error() {
    bar.hidden = true;
    showError('Upload failed');
  },

  completeAll(xhr) {
    const result = JSON.parse(xhr.responseText);
    if (result.status) {
      showLink(result.link);
    } else {
      showError(result.reason);
    }
    setTimeout(() => {
      bar.hidden = true;
    }, 1000);
  },
});
