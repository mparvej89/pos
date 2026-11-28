import { QueryDocumentSnapshot } from 'firebase/firestore';

export type PageSize = 10 | 20 | 50;

export interface PaginationParams {
  pageSize: PageSize;
  cursor?: QueryDocumentSnapshot | null;
  searchTerm?: string;
  filter?: string;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: PageSize;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  nextCursor?: QueryDocumentSnapshot | null;
  totalCount?: number;
}

/**
 * Tracks forward and backward page cursors for genuine Firestore keyset/startAfter pagination.
 */
export class CursorPager {
  private cursors: (QueryDocumentSnapshot | null)[] = [null];
  currentPage = 1;
  pageSize: PageSize = 10;
  hasNextPage = false;

  reset(): void {
    this.cursors = [null];
    this.currentPage = 1;
    this.hasNextPage = false;
  }

  get currentCursor(): QueryDocumentSnapshot | null {
    return this.cursors[this.currentPage - 1] ?? null;
  }

  recordPage(cursorForNext: QueryDocumentSnapshot | null | undefined, hasNext: boolean): void {
    this.hasNextPage = hasNext;
    if (cursorForNext) {
      this.cursors[this.currentPage] = cursorForNext;
    }
  }

  canGoPrev(): boolean {
    return this.currentPage > 1;
  }

  canGoNext(): boolean {
    return this.hasNextPage;
  }

  nextPage(): boolean {
    if (!this.canGoNext()) return false;
    this.currentPage++;
    return true;
  }

  prevPage(): boolean {
    if (!this.canGoPrev()) return false;
    this.currentPage--;
    return true;
  }

  setPageSize(size: PageSize): boolean {
    if (this.pageSize === size) return false;
    this.pageSize = size;
    this.reset();
    return true;
  }
}
