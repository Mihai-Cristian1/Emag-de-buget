import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Home } from './home';

describe('Home', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('loads and displays backend health', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();

    const request = httpTesting.expectOne('/api/health');
    expect(request.request.method).toBe('GET');
    request.flush({ status: 'ok', timestamp: '2026-12-15T10:00:00.000Z' });

    await fixture.whenStable();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Backend status:');
    expect(text).toContain('ok');
    expect(text).toContain('2026-12-15T10:00:00.000Z');
  });

  it('shows an error state when the backend is unreachable', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();

    const request = httpTesting.expectOne('/api/health');
    request.flush('Unavailable', { status: 503, statusText: 'Service Unavailable' });

    await fixture.whenStable();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Unable to reach the backend API');
  });
});
