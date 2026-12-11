// 改名用網頁輸入框，手機中文輸入法才能正常打字。

export function openRename(current, onOk) {
  const modal = document.getElementById('rename');
  const input = document.getElementById('rename-input');
  const form = document.getElementById('rename-form');
  const cancel = document.getElementById('rename-cancel');
  if (!modal || !input || !form || !cancel) return;

  modal.classList.remove('hidden');
  input.value = String(current || '').slice(0, 8);
  input.focus();

  const close = () => {
    modal.classList.add('hidden');
    form.onsubmit = null;
    cancel.onclick = null;
    modal.onclick = null;
  };

  modal.onclick = (event) => {
    if (event.target === modal) close();
  };
  cancel.onclick = () => close();
  form.onsubmit = (event) => {
    event.preventDefault();
    const name = input.value.trim().slice(0, 8);
    close();
    if (name) onOk(name);
  };
}
