import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { HealthResponse, HealthService } from '../../core/api/health.service';

@Component({
  selector: 'app-home',
  imports: [MatCardModule, MatButtonModule, MatProgressSpinnerModule],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  private readonly healthService = inject(HealthService);

  protected readonly health = signal<HealthResponse | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.refreshHealth();
  }

  protected refreshHealth(): void {
    this.loading.set(true);
    this.error.set(null);

    this.healthService.checkHealth().subscribe({
      next: (response) => {
        this.health.set(response);
        this.loading.set(false);
      },
      error: () => {
        this.health.set(null);
        this.error.set('Unable to reach the backend API. Is the server running?');
        this.loading.set(false);
      },
    });
  }
}
