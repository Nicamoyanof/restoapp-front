import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { MenuProductComponent } from './components/menu-product/menu-product.component';
import { ProductService } from '@/app/services/product.service';
import { CategoryProductService } from '@/app/services/category-product.service';
import { DropzoneModule } from 'ngx-dropzone-wrapper';
import Swal from 'sweetalert2';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';

@Component({
  selector: 'app-listing',
  imports: [
    MenuProductComponent,
    CommonModule,
    DropzoneModule,
    FormsModule,
    ReactiveFormsModule,
  ],
  templateUrl: './listing.component.html',
  styles: ``,
})
export class ListingComponent implements OnInit {
  products: any[] = [];
  filteredProducts: any[] = [];
  categories: any[] = [];
  formGroup: any;

  constructor(
    private productService: ProductService,
    private categoryService: CategoryProductService,
    private formBuilder: FormBuilder
  ) {
    this.formGroup = this.formBuilder.group({
      name: [''],
      categoryId: [null],
    });
  }

  ngOnInit(): void {
    this.categoryService.getCategoryProducts().subscribe((categories: any) => {
      this.categories = categories;
      this.productService.getProducts().subscribe((products: any) => {
        this.products = products.map((product: any) => {
          const category = this.categories.find(
            (cat) => String(cat.categoryId) === String(product.categoryId)
          );
          return {
            ...product,
            category: category ? category.name : 'Sin categoría',
          };
        });
        this.applyFilters();
      });
    });

    this.formGroup.valueChanges.subscribe((values: any) => {
      this.applyFilters(values);
    });
  }

  private normalizeSearch(value: unknown): string {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es')
      .trim();
  }

  applyFilters(values: { name?: string; categoryId?: string | number | null } = this.formGroup.getRawValue()): void {
    const search = this.normalizeSearch(values.name);
    const categoryId = values.categoryId ? String(values.categoryId) : '';

    this.filteredProducts = this.products.filter((product) => {
      const matchesName = !search || this.normalizeSearch(product?.name).includes(search);
      const matchesCategory = !categoryId || String(product?.categoryId ?? '') === categoryId;
      return matchesName && matchesCategory;
    });
  }

  reload() {}

  deleteProduct(productId: number) {
    //swal
    Swal.fire({
      title: '¿Estás seguro?',
      text: 'No podrás deshacer esta acción',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed) {
        this.productService.deleteProduct(productId).subscribe(() => {
          this.products = this.products.filter(
            (product) => product.productId !== productId
          );
        });
      }
    });
  }
}
