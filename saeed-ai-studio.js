"use strict";
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("generationForm");
  const prompt = document.getElementById("prompt");
  const promptCount = document.getElementById("promptCount");
  const fileInput = document.getElementById("referenceImage");
  const preview = document.getElementById("referencePreview");
  const thumb = document.getElementById("referenceThumb");
  const fileName = document.getElementById("referenceName");
  const fileSize = document.getElementById("referenceSize");
  const removeButton = document.getElementById("removeReference");
  const notice = document.getElementById("generationNotice");
  let previewUrl = null;

  prompt.addEventListener("input", () => {
    promptCount.textContent = prompt.value.length + " / 2000";
  });

  function clearReference() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    fileInput.value = "";
    thumb.removeAttribute("src");
    preview.classList.add("hidden");
  }

  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type) || file.size > 10 * 1024 * 1024) {
      clearReference();
      notice.textContent = "Choose a PNG, JPG or WebP image no larger than 10 MB.";
      notice.classList.remove("hidden");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    thumb.src = previewUrl;
    fileName.textContent = file.name;
    fileSize.textContent = (file.size / (1024 * 1024)).toFixed(2) + " MB · local preview";
    preview.classList.remove("hidden");
    notice.classList.add("hidden");
  });

  removeButton.addEventListener("click", clearReference);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!prompt.value.trim()) {
      prompt.focus();
      return;
    }
    notice.textContent = "Your prompt and settings are ready, but no video has been submitted or generated. Secure sign-in, a verified video-provider API and the asynchronous job service must be connected before this button can launch a real generation.";
    notice.classList.remove("hidden");
  });

  window.addEventListener("beforeunload", () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  });
});
