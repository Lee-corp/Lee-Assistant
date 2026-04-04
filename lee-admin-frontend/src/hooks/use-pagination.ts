import { useState } from 'react';

export function usePagination(pageSize = 20) {
  const [offset, setOffset] = useState(0);

  const reset = () => setOffset(0);

  return { offset, limit: pageSize, setOffset, reset };
}
