import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonButton,
  IonIcon,
  IonBadge,
  IonSpinner
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { chevronBackOutline, chevronForwardOutline } from 'ionicons/icons';
import { PageSize } from '../../../core/models/pagination.model';

@Component({
  selector: 'app-pagination-controls',
  standalone: true,
  imports: [CommonModule, IonButton, IonIcon, IonSpinner],
  templateUrl: './pagination-controls.component.html',
  styleUrls: ['./pagination-controls.component.scss']
})
export class PaginationControlsComponent {
  @Input() page: number = 1;
  @Input() pageSize: PageSize = 10;
  @Input() itemCount: number = 0;
  @Input() hasNextPage: boolean = false;
  @Input() hasPrevPage: boolean = false;
  @Input() isLoading: boolean = false;
  @Input() totalCount?: number;

  @Output() pageChange = new EventEmitter<number>();
  @Output() pageSizeChange = new EventEmitter<PageSize>();

  readonly pageSizes: PageSize[] = [10, 20, 50];

  constructor() {
    addIcons({ chevronBackOutline, chevronForwardOutline });
  }

  onPrev(): void {
    if (this.hasPrevPage && !this.isLoading) {
      this.pageChange.emit(this.page - 1);
    }
  }

  onNext(): void {
    if (this.hasNextPage && !this.isLoading) {
      this.pageChange.emit(this.page + 1);
    }
  }

  onSizeSelect(size: PageSize): void {
    if (this.pageSize !== size && !this.isLoading) {
      this.pageSizeChange.emit(size);
    }
  }
}
