import { OrdersService } from '@/app/services/orders.service';
import { DecimalPipe } from '@angular/common';
import { getOrderPaymentAmounts } from '@common/order-payment';
import {
  Component,
  EventEmitter,
  Input,
  NgZone,
  OnChanges,
  Output,
  TemplateRef,
  SimpleChanges,
} from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { SelectFormInputDirective } from '@core/directives/select-form-input.directive';
import {
  NgbModal,
  NgbModalOptions,
  NgbRatingModule,
  NgbTooltip,
} from '@ng-bootstrap/ng-bootstrap';
import { NouisliderModule } from 'ng2-nouislider';
import { finalize } from 'rxjs';
import Swal from 'sweetalert2';

interface CheckoutPaymentMethod {
  paymentMethodId: number;
  name: string;
  discountPercent?: number;
}

@Component({
  selector: 'app-order-summary',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    NouisliderModule,
    NgbRatingModule,
    SelectFormInputDirective,
    NgbTooltip,
    DecimalPipe,
  ],
  templateUrl: './order-summary.component.html',
  styles: `
    .order-item-text {
      flex: 1 1 12rem;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .order-quantity {
      width: 3rem;
    }

    .payment-option {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 2.75rem;
      cursor: pointer;
    }

    .discount-input {
      max-width: 9rem;
    }
  `,
})
export class OrderSummaryComponent implements OnChanges {
  value: number = 1;
  meatValue: number = 2;
  indianValue: number = 2;
  @Input() categoriesProducts: any[] = [];
  @Input() products: any[] = [];
  productsFiltered: any[] = [];
  productChoices: { value: string; label: string; selected?: boolean }[] = [];
  qty: number = 0;
  specialRequest: string = '';
  @Output() addItemEvent = new EventEmitter<any>();
  @Output() updateItemInOrder = new EventEmitter<any>();
  @Input() order: any = null;
  @Input() paymentMethods: CheckoutPaymentMethod[] = [];
  selectedPaymentId: number | null = null;
  discountOverride?: number | null;
  isSubmittingPayment = false;
  paymentQueued = false;
  @Output() refreshOrder = new EventEmitter<void>();
  categorySelected: string | number | null = null;
  productSelected: string | number | null = null;
  @Input() isEditing: boolean = false;

  constructor(
    private modalService: NgbModal,
    private orderService: OrdersService,
    private zone: NgZone,
  ) {
    this.productsFiltered = this.products;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['products']) {
      this.filterProductsByCategory();
    }
    const orderChange = changes['order'];
    if (orderChange && orderChange.previousValue?.id !== this.order?.id) {
      this.selectedPaymentId = this.order?.paymentMethod || null;
      this.discountOverride = undefined;
      this.paymentQueued = false;
    }
  }

  get selectedPayment(): CheckoutPaymentMethod | undefined {
    return this.paymentMethods.find(method => method.paymentMethodId === this.selectedPaymentId);
  }

  get suggestedDiscount(): number {
    return this.selectedPayment?.discountPercent ?? 0;
  }

  get discountPercent(): number | null {
    if (this.isEditing && this.order?.paymentMethod === this.selectedPaymentId) {
      return this.order?.discount ?? this.suggestedDiscount;
    }
    return this.discountOverride === undefined ? this.suggestedDiscount : this.discountOverride;
  }

  get validDiscount(): boolean {
    const discount = this.discountPercent;
    return discount !== null && Number.isFinite(discount) && discount >= 0
      && discount <= 100 && Number(discount.toFixed(2)) === discount;
  }

  get paymentAmounts() {
    return getOrderPaymentAmounts(this.order?.total ?? 0, this.discountPercent ?? 0);
  }

  get paymentBusy(): boolean {
    return this.isSubmittingPayment || this.paymentQueued;
  }

  // Handlers for the first counter:
  handleMinusValue(item: any) {
    // preguntar si esta seguro de querer agregar un item mas con sweetalert
    Swal.fire({
      title: '¿Estás seguro?',
      text: '¿Quieres quitar un item de la lista?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, quitar',
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed && item.quantity > 1) {
        this.updateItemInOrder.emit({
          itemId: item.id,
          qty: item.quantity - 1,
        });
      }
    });
  }

  handlePlusValue(item: any) {
    Swal.fire({
      title: '¿Estás seguro?',
      text: '¿Quieres agregar un item a la lista?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, agregar',
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed) {
        this.updateItemInOrder.emit({
          itemId: item.id,
          qty: item.quantity + 1,
        });
      }
    });
  }

  // Handlers for the second counter:
  handleMinusMeat() {
    if (this.meatValue > 0) {
      this.meatValue--;
    }
  }

  handlePlusMeat() {
    if (this.meatValue < 100) {
      this.meatValue++;
    }
  }
  // Handlers for the second counter:
  handleMinusIndian() {
    if (this.indianValue > 0) {
      this.indianValue--;
    }
  }

  handlePlusIndian() {
    if (this.indianValue < 100) {
      this.indianValue++;
    }
  }

  addItem() {
    if (this.productSelected && this.qty > 0) {
      const newItem = {
        productId: Number(this.productSelected),
        qty: this.qty,
        notes: this.specialRequest,
      };
      this.addItemEvent.emit(newItem);
      this.modalService.dismissAll(); // Cierra el modal después de agregar el ítem
      // Reset form fields
      this.productSelected = null;
      this.qty = 1;
      this.specialRequest = '';
    }
  }
  openModal(content: TemplateRef<HTMLElement>, options: NgbModalOptions) {
    this.modalService.open(content, options);
  }

  filterProductsByCategory() {
    const cat = this.categorySelected;
    this.productsFiltered = cat
      ? this.products.filter((p) => String(p.categoryId) === String(cat))
      : [...this.products];

    // reset selección de producto
    this.productSelected = null;

    // mapear a ChoiceItem y emitir como payload
    const items = this.productsFiltered.map((p) => ({
      value: String(p.productId),
      label: `${p.name} - $ ${p.price.toFixed(2)}`,
    }));

    // Choices owns these options; Angular must not also render them with @for.
    this.productChoices = [
      { value: '', label: 'Seleccionar producto', selected: true },
      ...items,
    ];
  }
  getProductName(item: any): string {
    const product = this.products.find(
      (prod) => prod.productId === item.productId,
    );
    return product ? product.name : 'Unknown Product';
  }
  getNoteMaxLength(item: any): string {
    if (item.notes && item.notes.length > 30) {
      return item.notes.substring(0, 30) + '...';
    }
    return item.notes;
  }

  getQtyItems(order: any): number {
    return order.items.reduce(
      (total: number, item: any) => total + item.quantity,
      0,
    );
  }

  closeOrder() {
    const paymentMethodId = this.selectedPayment?.paymentMethodId;
    if (!paymentMethodId || this.paymentBusy || (!this.isEditing && !this.validDiscount)) return;

    this.isSubmittingPayment = true;
    const discountPercent = this.discountPercent ?? this.suggestedDiscount;
    const request = this.isEditing
      ? this.orderService.changePaymentMethod(this.order.id, paymentMethodId)
      : this.orderService.closeOrder(this.order.id, { paymentMethodId, discountPercent });

    request.pipe(finalize(() => this.isSubmittingPayment = false)).subscribe({
      next: response => {
        if (response?.offlineQueued) {
          this.paymentQueued = true;
          return;
        }
        if (this.isEditing) {
          this.order = { ...this.order, paymentMethod: paymentMethodId, discount: discountPercent };
        }
        Swal.fire(
          this.isEditing ? 'Medio de pago guardado' : 'Cobro confirmado',
          this.isEditing ? '' : 'El pedido quedó cerrado. Ya podés imprimir el ticket o liberar la mesa.',
          'success',
        );
        this.refreshOrder.emit();
      },
      error: () => {
        Swal.fire('Error', this.isEditing
          ? 'No se pudo guardar el medio de pago. Volvé a intentar.'
          : 'No se pudo confirmar el cobro. Revisá el estado de la mesa y volvé a intentar.', 'error');
      },
    });
  }

  cancelOrder() {
    Swal.fire({
      title: '¿Estás seguro?',
      text: 'Esta acción no se puede deshacer.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, cancelar orden',
      cancelButtonText: 'No, mantener orden',
    }).then((result) => {
      if (result.isConfirmed) {
        this.orderService.cancelOrder(this.order.id).subscribe({
          next: (response) => {
            if (response?.offlineQueued) {
              Swal.fire('Cancelación pendiente', 'El pedido se actualizará cuando vuelva la conexión.', 'warning');
              return;
            }

            Swal.fire({
              icon: 'success',
              title: 'Orden cancelada',
              text: 'La orden se ha cancelado exitosamente.',
            });
            this.refreshOrder.emit();
          },
          error: (err) => {
            Swal.fire({
              icon: 'error',
              title: 'Error al cancelar la orden',
              text: 'Por favor, intenta nuevamente.',
            });
          },
        });
      }
    });
  }

  removeItem(item: any) {
    Swal.fire({
      title: '¿Estás seguro?',
      text: 'Esta acción no se puede deshacer.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'No, mantener',
    }).then((result) => {
      if (result.isConfirmed) {
        this.orderService
          .removeItemFromOrder(this.order.id, item.id)
          .subscribe({
            next: () => {
              Swal.fire({
                icon: 'success',
                title: 'Artículo eliminado',
                text: 'El artículo se ha eliminado exitosamente.',
              });
              this.refreshOrder.emit();
            },
            error: () => {
              Swal.fire({
                icon: 'error',
                title: 'Error al eliminar el artículo',
                text: 'Por favor, intenta nuevamente.',
              });
            },
          });
      }
    });
  }

  getProdMaxLength(): number {
    const selectedProduct = this.products.find(
      (p) => p.productId == this.productSelected,
    );
    // If the product allows selling without stock, length is virtually unlimited
    return selectedProduct
      ? selectedProduct.sendWithoutStock
        ? 1000000
        : selectedProduct.trackStock
        ? selectedProduct.stock
        : 1000000
      : 0;
  }

  getStockStatus(): string {
    const selectedProduct = this.products.find(
      (p) => p.productId == this.productSelected,
    );
    if (!selectedProduct) return 'No seleccionado';
    if (selectedProduct.stock <= 0) return 'Sin stock';
    if (selectedProduct.stock < 5) return 'Bajo stock';
    return 'En stock';
  }

  onQtyChange() {
    if (this.qty < 0) {
      this.zone.run(() => {
        this.qty = 0;
      });
      return;
    }
    
    const maxLength = this.getProdMaxLength();
    if (this.qty > maxLength) {
      this.zone.run(() => {
        this.qty = maxLength;
      });
    }
  }

  onSpecialRequestChange() {
    if (this.specialRequest.length > 300) {
      this.zone.run(() => {
        this.specialRequest = this.specialRequest.substring(0, 300);
      });
    }
  }
}
