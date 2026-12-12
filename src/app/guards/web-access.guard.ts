import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, take } from 'rxjs';
import { WebAccessService } from '@/app/services/web-access.service';

export const webAccessGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(WebAccessService).canView$.pipe(
    take(1),
    map(canView => canView || router.createUrlTree(['/index'])),
  );
};
