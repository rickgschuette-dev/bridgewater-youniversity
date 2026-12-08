(function () {
  var field = document.getElementById('submission-key');
  if (field && window.crypto && window.crypto.randomUUID) field.value = window.crypto.randomUUID();
})();
