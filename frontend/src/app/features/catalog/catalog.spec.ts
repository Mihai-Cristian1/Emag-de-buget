import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CatalogPage } from './catalog';

describe('CatalogPage', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CatalogPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('loads shops and priced listings and renders a listing card', async () => {
    const fixture = TestBed.createComponent(CatalogPage);
    fixture.detectChanges();

    httpTesting.expectOne('/api/shops').flush({
      shops: [
        {
          id: 1,
          ownerId: 2,
          name: 'Pixel Keys',
          description: 'Great keys',
          logoUrl: null,
          isActive: true,
          createdAt: '2026-12-15T10:00:00.000Z',
          updatedAt: '2026-12-15T10:00:00.000Z',
        },
      ],
    });
    httpTesting.expectOne('/api/listings').flush({
      listings: [
        {
          id: 5,
          shopId: 1,
          title: 'Stellar Odyssey',
          platform: 'STEAM',
          description: 'Space game',
          basePriceCents: 2999,
          stock: 4,
          coverImageUrl: null,
          isActive: true,
          createdAt: '2026-12-15T10:00:00.000Z',
          updatedAt: '2026-12-15T10:00:00.000Z',
          shop: { id: 1, name: 'Pixel Keys', logoUrl: null },
          price: {
            basePriceCents: 2999,
            taxCents: 570,
            marginRate: 0.1,
            marginCents: 300,
            finalPriceCents: 3869,
            luckFactor: 0.25,
            pityCount: 2,
            rolledAt: '2026-12-15T10:00:00.000Z',
          },
        },
      ],
    });

    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Stellar Odyssey');
    expect(element.textContent).toContain('Pixel Keys');
    expect(element.textContent).toContain('€38.69');
    expect(element.textContent).toContain('+10%');
  });
});
