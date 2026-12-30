'use strict';
(function () {
    /* ------------------------------------------------------------- sidebar */

    var side = document.querySelector('[data-side]');
    var toggle = document.querySelector('[data-side-toggle]');
    if (side && toggle) {
        toggle.addEventListener('click', function () {
            side.classList.toggle('is-open');
        });
        document.addEventListener('click', function (event) {
            if (window.innerWidth >= 960) return;
            if (!side.classList.contains('is-open')) return;
            if (side.contains(event.target) || toggle.contains(event.target)) return;
            side.classList.remove('is-open');
        });
    }

    /* ---------------------------------------------------------- spec rows */

    var specWrap = document.querySelector('[data-specs]');
    var specTemplate = document.getElementById('spec-row');
    if (specWrap && specTemplate) {
        document.querySelector('[data-spec-add]').addEventListener('click', function () {
            specWrap.appendChild(specTemplate.content.cloneNode(true));
        });
        specWrap.addEventListener('click', function (event) {
            var button = event.target.closest('[data-spec-remove]');
            if (!button) return;
            var row = button.closest('.ad-spec-row');
            if (specWrap.querySelectorAll('.ad-spec-row').length > 1) row.remove();
            else {
                row.querySelectorAll('input').forEach(function (input) {
                    input.value = '';
                });
            }
        });
    }

    /* -------------------------------------------------------------- editor */

    var editor = document.querySelector('[data-editor]');
    if (editor) {
        var area = editor.querySelector('[data-editor-area]');
        var input = editor.querySelector('[data-editor-input]');
        var file = editor.querySelector('[data-editor-file]');

        editor.querySelectorAll('[data-cmd]').forEach(function (button) {
            button.addEventListener('click', function (event) {
                event.preventDefault();
                area.focus();
                var command = button.getAttribute('data-cmd');
                var value = button.getAttribute('data-value') || null;
                if (command === 'createLink') {
                    var url = window.prompt('Link address (https://…)');
                    if (url) document.execCommand('createLink', false, url);
                    return;
                }
                document.execCommand(command, false, value);
                sync();
            });
        });

        function sync() {
            if (input && area) input.value = area.innerHTML;
        }

        area.addEventListener('input', sync);
        area.addEventListener('blur', sync);

        var imageButton = editor.querySelector('[data-image]');
        if (imageButton && file) {
            imageButton.addEventListener('click', function (event) {
                event.preventDefault();
                file.click();
            });
            file.addEventListener('change', function () {
                if (!file.files || !file.files[0]) return;
                var data = new FormData();
                data.append('file', file.files[0]);
                imageButton.textContent = 'Uploading…';
                fetch('/admin/media/upload', { method: 'POST', body: data })
                    .then(function (response) {
                        return response.json();
                    })
                    .then(function (result) {
                        imageButton.textContent = 'Image';
                        if (!result.ok) {
                            window.alert(result.error || 'Upload failed');
                            return;
                        }
                        area.focus();
                        document.execCommand('insertHTML', false, '<p><img src="' + result.url + '" alt=""></p>');
                        sync();
                    })
                    .catch(function () {
                        imageButton.textContent = 'Image';
                        window.alert('Upload failed. Check your connection.');
                    });
            });
        }

        var form = editor.closest('form');
        if (form) form.addEventListener('submit', sync);
    }

    /* -------------------------------------------------------- media picker */

    document.querySelectorAll('[data-media-id]').forEach(function (button) {
        button.addEventListener('click', function () {
            var id = button.getAttribute('data-media-id');
            var cover = document.querySelector('input[name="cover_image"]') || document.querySelector('input[name="image_id"]');
            if (cover) {
                cover.value = id;
                cover.style.outline = '2px solid #ff6900';
                setTimeout(function () {
                    cover.style.outline = '';
                }, 900);
            }
        });
    });
})();
