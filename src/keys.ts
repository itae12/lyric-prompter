/** 프롬프터에서 키를 눌렀을 때 옮길 줄 수. 줄 이동 키가 아니면 null. 블루투스 페이지 넘김 페달은 대부분 PageUp/PageDown이나 화살표 키를 보낸다. */
export function keyToStep(key: string): 1 | -1 | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
    case 'PageDown':
    case ' ':
      return 1;
    case 'ArrowLeft':
    case 'ArrowUp':
    case 'PageUp':
      return -1;
    default:
      return null;
  }
}
