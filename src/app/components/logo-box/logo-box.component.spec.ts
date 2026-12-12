import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { LogoBoxComponent } from './logo-box.component';

describe('LogoBoxComponent', () => {
  let component: LogoBoxComponent;
  let fixture: ComponentFixture<LogoBoxComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LogoBoxComponent],
      providers: [provideRouter([])],
    })
    .compileComponents();

    fixture = TestBed.createComponent(LogoBoxComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('links to the restaurant dashboard', () => {
    const logo = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(logo.getAttribute('href')).toBe('/index');
  });
});
