import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CartView } from './cart.models';
import { CartService } from './cart.service';

const cartFixture: CartView = {
  items: [],
  totals: { subtotalCents: 0, taxCents: 0, marginCents: 0, totalCents: 0 },
};

describe('CartService', () => {
  let service: CartService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CartService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('loads the cart from /api/cart', () => {
    let received: CartView | undefined;
    service.getCart().subscribe((cart) => {
      received = cart;
    });
    const request = httpTesting.expectOne('/api/cart');
    expect(request.request.method).toBe('GET');
    request.flush({ cart: cartFixture });
    expect(received).toEqual(cartFixture);
  });

  it('adds, updates, removes, and refreshes cart items with the right requests', () => {
    service.addItem(5, 2).subscribe();
    const add = httpTesting.expectOne('/api/cart/items');
    expect(add.request.method).toBe('POST');
    expect(add.request.body).toEqual({ listingId: 5, quantity: 2 });
    add.flush({ cart: cartFixture });

    service.updateQuantity(7, 3).subscribe();
    const update = httpTesting.expectOne('/api/cart/items/7');
    expect(update.request.method).toBe('PATCH');
    expect(update.request.body).toEqual({ quantity: 3 });
    update.flush({ cart: cartFixture });

    service.removeItem(7).subscribe();
    const remove = httpTesting.expectOne('/api/cart/items/7');
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ cart: cartFixture });

    service.refreshItem(7).subscribe();
    const refresh = httpTesting.expectOne('/api/cart/items/7/refresh');
    expect(refresh.request.method).toBe('POST');
    refresh.flush({ cart: cartFixture });
  });
});
