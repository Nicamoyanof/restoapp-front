import { Component, DestroyRef, EventEmitter, inject, Input, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LogoBoxComponent } from '../../../components/logo-box/logo-box.component';
import { changetheme } from '@store/layout/layout-action';
import { LayoutState } from '@store/layout/layout-reducers';
import { Store } from '@ngrx/store';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { SimplebarAngularModule } from 'simplebar-angular';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { ClientService } from '@/app/services/client.service';
import { WebAccessService } from '@/app/services/web-access.service';

@Component({
  selector: 'app-topbar',
  imports: [
    LogoBoxComponent,
    NgbDropdownModule,
    SimplebarAngularModule,
  ],
  templateUrl: './topbar.component.html',
  styles: ``,
})
export class TopbarComponent {
  @Input() menuExpanded = false;
  @Output() mobileMenuButtonClicked = new EventEmitter();
  private readonly destroyRef = inject(DestroyRef);
  private readonly webAccess = inject(WebAccessService);
  color!: string;
  store = inject(Store);
  name: any;
  picture: any;
  constructor(
    private auth: AuthService,
    private router: Router,
    private clientService: ClientService,
  ) {}

  ngOnInit(): void {
    this.store.select('layout').pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data: LayoutState) => {
      this.color = data.LAYOUT_THEME;
    });
    this.auth.user$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((profile) => {
      this.name = profile?.name;
      this.picture = profile?.picture;
    });
  }

  toggleMobileMenu() {
    this.mobileMenuButtonClicked.emit();
  }

  changeTheme() {
    const color = document.documentElement.getAttribute('data-bs-theme');
    if (color == 'light') {
      this.store.dispatch(changetheme({ color: 'dark' }));
    } else {
      this.store.dispatch(changetheme({ color: 'light' }));
    }
  }

  logout() {
    this.webAccess.clearVisit();
    localStorage.removeItem('client');
    this.clientService.clearClient();
    this.auth.logout();
    this.router.navigate(['/auth/signin']);
  }
}
