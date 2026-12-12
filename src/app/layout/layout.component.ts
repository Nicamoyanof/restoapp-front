import { Component, DestroyRef, HostListener, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { Store } from '@ngrx/store';
import { changesidebarsize } from '@store/layout/layout-action';
import { LayoutState } from '@store/layout/layout-reducers';
import { MainNavComponent } from './components/main-nav/main-nav.component';
import { TopbarComponent } from './components/topbar/topbar.component';
import { FooterComponent } from './components/footer/footer.component';

@Component({
  selector: 'app-layout',
  imports: [MainNavComponent, TopbarComponent, FooterComponent, RouterOutlet],
  templateUrl: './layout.component.html',
})
export class LayoutComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private desktopSize = 'sm-hover';
  private mobileMenuOpen = false;

  get menuExpanded(): boolean {
    return this.isMobileLayout ? this.mobileMenuOpen : this.desktopSize === 'sm-hover-active';
  }

  private get isMobileLayout(): boolean {
    return window.innerWidth <= 1140;
  }

  ngOnInit(): void {
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.setMobileMenu(false);
      }
    });

    this.store.select('layout').pipe(takeUntilDestroyed(this.destroyRef)).subscribe((layout: LayoutState) => {
      const root = document.documentElement;
      root.setAttribute('data-bs-theme', layout.LAYOUT_THEME);
      root.setAttribute('data-menu-color', layout.MENU_COLOR);
      root.setAttribute('data-topbar-color', layout.TOPBAR_COLOR);
      if (layout.MENU_SIZE !== 'hidden') {
        this.desktopSize = layout.MENU_SIZE;
      }
      this.onResize();
    });

    this.destroyRef.onDestroy(() => this.setMobileMenu(false));
  }

  @HostListener('window:resize')
  onResize(): void {
    if (!this.isMobileLayout) {
      this.setMobileMenu(false);
    }
    document.documentElement.setAttribute('data-menu-size', this.isMobileLayout ? 'hidden' : this.desktopSize);
  }

  onToggleMobileMenu(): void {
    if (this.isMobileLayout) {
      this.setMobileMenu(!this.mobileMenuOpen);
      if (this.mobileMenuOpen) {
        document.getElementById('main-menu')?.focus({ preventScroll: true });
      }
      return;
    }

    const size = this.desktopSize === 'sm-hover' ? 'sm-hover-active' : 'sm-hover';
    this.store.dispatch(changesidebarsize({ size }));
  }

  @HostListener('document:click', ['$event'])
  closeMobileMenuOnOutsideClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (this.mobileMenuOpen && !target?.closest('.main-nav, .button-toggle-menu')) {
      this.setMobileMenu(false);
    }
  }

  @HostListener('document:keydown.escape')
  closeMobileMenuOnEscape(): void {
    if (this.mobileMenuOpen) {
      this.setMobileMenu(false);
      document.querySelector<HTMLElement>('.button-toggle-menu')?.focus();
    }
  }

  private setMobileMenu(open: boolean): void {
    this.mobileMenuOpen = open;
    document.documentElement.classList.toggle('sidebar-enable', open);
  }
}
