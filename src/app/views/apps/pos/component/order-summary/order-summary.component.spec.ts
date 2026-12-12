import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbModal, NgbModalConfig } from '@ng-bootstrap/ng-bootstrap';
import { OrdersService } from '@/app/services/orders.service';
import { of, Subject } from 'rxjs';
import Swal from 'sweetalert2';

import { OrderSummaryComponent } from './order-summary.component';

describe('OrderSummaryComponent', () => {
  let component: OrderSummaryComponent;
  let fixture: ComponentFixture<OrderSummaryComponent>;
  let modal: NgbModal;
  let orders: jasmine.SpyObj<OrdersService>;

  beforeEach(async () => {
    orders = jasmine.createSpyObj<OrdersService>('OrdersService', ['closeOrder', 'changePaymentMethod']);
    orders.closeOrder.and.returnValue(of(null));
    orders.changePaymentMethod.and.returnValue(of(null));
    spyOn(Swal, 'fire').and.stub();
    await TestBed.configureTestingModule({
      imports: [OrderSummaryComponent],
      providers: [{ provide: OrdersService, useValue: orders }],
    })
    .compileComponents();

    fixture = TestBed.createComponent(OrderSummaryComponent);
    component = fixture.componentInstance;
    modal = TestBed.inject(NgbModal);
    TestBed.inject(NgbModalConfig).animation = false;
    fixture.componentRef.setInput('order', { id: 1, items: [], total: 0 });
    fixture.componentRef.setInput('categoriesProducts', [
      { categoryId: 1, name: 'Bebidas' },
      { categoryId: 2, name: 'Comidas' },
      { categoryId: 3, name: 'Sin productos' },
    ]);
    fixture.componentRef.setInput('products', [
      { productId: 11, categoryId: 1, name: 'Agua', price: 100 },
      { productId: 12, categoryId: 1, name: 'Jugo', price: 200 },
      { productId: 21, categoryId: 2, name: 'Pizza', price: 300 },
    ]);
    fixture.detectChanges();
  });

  afterEach(() => modal.dismissAll());

  async function renderModal() {
    fixture.nativeElement.querySelector('.card-header button').click();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function setPaymentMethods() {
    fixture.componentRef.setInput('paymentMethods', [
      { paymentMethodId: 3, name: 'Efectivo', discountPercent: 10 },
      { paymentMethodId: 4, name: 'Tarjeta', discountPercent: 5 },
    ]);
    fixture.componentRef.setInput('order', { id: 1, items: [], total: 1000 });
    fixture.detectChanges();
  }

  it('suggests the method discount and applies a custom percentage only to the order', () => {
    setPaymentMethods();
    component.selectedPaymentId = 3;
    expect(component.paymentAmounts.totalCents).toBe(90000);
    component.discountOverride = 12.5;
    component.selectedPaymentId = 4;
    expect(component.paymentAmounts.totalCents).toBe(87500);
    component.closeOrder();
    expect(orders.closeOrder).toHaveBeenCalledOnceWith(1, { paymentMethodId: 4, discountPercent: 12.5 });
  });

  it('sends zero explicitly when the discount is removed and rejects an invalid percentage', () => {
    setPaymentMethods();
    component.selectedPaymentId = 3;
    component.discountOverride = 100.01;
    component.closeOrder();
    expect(orders.closeOrder).not.toHaveBeenCalled();
    component.discountOverride = 0;
    component.closeOrder();
    expect(orders.closeOrder).toHaveBeenCalledOnceWith(1, { paymentMethodId: 3, discountPercent: 0 });
  });

  it('prevents a duplicate close and leaves an offline close pending', () => {
    setPaymentMethods();
    const response = new Subject<{ offlineQueued?: boolean } | null>();
    orders.closeOrder.and.returnValue(response);
    spyOn(component.refreshOrder, 'emit');
    component.selectedPaymentId = 3;
    component.closeOrder();
    component.closeOrder();
    expect(orders.closeOrder).toHaveBeenCalledTimes(1);
    response.next({ offlineQueued: true });
    response.complete();
    expect(component.paymentQueued).toBeTrue();
    expect(component.refreshOrder.emit).not.toHaveBeenCalled();
  });

  async function selectCategory(value: string) {
    const wrapper = document.querySelector('#category')!.closest('.choices')!;
    const choice = wrapper.querySelector<HTMLElement>(
      `.choices__list--dropdown [data-choice][data-value="${value}"]`,
    )!;
    choice.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    choice.click();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function productValues() {
    const wrapper = document.querySelector('#product')!.closest('.choices')!;
    return Array.from(wrapper.querySelectorAll<HTMLElement>(
      '.choices__list--dropdown [data-choice][data-value]',
    )).map(el => el.dataset['value']).filter(Boolean);
  }

  it('filters products when the first category is chosen', async () => {
    await renderModal();
    await selectCategory('1');
    expect(component.categorySelected).toBe('1');
    expect(productValues()).toEqual(['11', '12']);
  });

  it('shows all products before selecting a category and when clearing it', async () => {
    await renderModal();
    expect(productValues()).toEqual(['11', '12', '21']);
    await selectCategory('2');
    await selectCategory('');
    expect(productValues()).toEqual(['11', '12', '21']);
  });

  it('replaces the product list when switching categories', async () => {
    await renderModal();
    await selectCategory('2');
    expect(productValues()).toEqual(['21']);
    await selectCategory('1');
    expect(productValues()).toEqual(['11', '12']);
  });

  it('keeps search inside the selected category and clears search when changing category', async () => {
    await renderModal();
    await selectCategory('1');
    const input = document.querySelector('#product')!.closest('.choices')!
      .querySelector<HTMLInputElement>('input')!;
    input.value = 'Pizza';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(productValues()).not.toContain('21');
    await selectCategory('2');
    expect(input.value).toBe('');
    expect(productValues()).toEqual(['21']);
  });

  it('clears the previous product and handles empty categories', async () => {
    await renderModal();
    const choice = document.querySelector('#product')!.closest('.choices')!
      .querySelector<HTMLElement>('[data-choice][data-value="11"]')!;
    choice.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    choice.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.productSelected).toBe('11');
    await selectCategory('3');
    expect(component.productSelected).toBeFalsy();
    expect(productValues()).toEqual([]);
    await selectCategory('2');
    expect(productValues()).toEqual(['21']);
  });

  it('updates an open selector when products arrive after the category is selected', async () => {
    fixture.componentRef.setInput('products', []);
    fixture.detectChanges();
    await renderModal();
    await selectCategory('1');
    fixture.componentRef.setInput('products', [
      { productId: 11, categoryId: 1, name: 'Agua', price: 100 },
      { productId: 21, categoryId: 2, name: 'Pizza', price: 300 },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(productValues()).toEqual(['11']);
  });
});
