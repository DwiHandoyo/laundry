import { ApiProperty } from '@nestjs/swagger'

export class LoginDto {
  @ApiProperty({ example: 'owner@laundry.id' })
  email!: string

  @ApiProperty({ example: 'owner12345' })
  password!: string
}

export class RegisterDto {
  @ApiProperty({ example: 'Laundry Sepatu Bersih' })
  organizationName!: string

  @ApiProperty({ example: 'Rina Kartika' })
  name!: string

  @ApiProperty({ example: 'rina@bersih.id' })
  email!: string

  @ApiProperty({ example: '081298765432', required: false, nullable: true })
  phone?: string | null

  @ApiProperty({ example: 'rahasia123', minLength: 8 })
  password!: string
}

export class RefreshDto {
  @ApiProperty()
  refreshToken!: string
}
